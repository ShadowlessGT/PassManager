import {Capacitor,registerPlugin} from '@capacitor/core';
import {deriveVaultKey,fromBase64,toBase64,type EncryptedEnvelope} from './crypto';
import {parseEncryptedBackup,validateImportedVault} from './vaultTransfer';
import {decryptVault} from './crypto';
import type {VaultData} from './types';
import {BackupJsonReader} from './backupJsonReader';

// V2 is a sequence of independently authenticated frames. The final frame is
// mandatory, so truncation, reordering and appended data are rejected.
const MAGIC=new TextEncoder().encode('PAROLA2\n'), HEADER=40, FRAME=192*1024;
const enc=new TextEncoder();
type Native={
  beginStream(o:{filename:string;expectedBytes?:number}):Promise<{session:string}>;
  appendStream(o:{session:string;data:string}):Promise<void>;
  finishStream(o:{session:string}):Promise<{uri:string}>;
  reopenStream():Promise<{session:string}>;
  readStream(o:{session:string}):Promise<{data:string;done:boolean}>;
  closeStream(o:{session:string;abort:boolean}):Promise<void>;
};
const native=registerPlugin<Native>('ParolaDocumentExport');
export type BackupProgress={phase:'encrypt'|'verify'|'decrypt';bytes:number;total?:number};
export type Progress=(p:BackupProgress)=>void;
const concat=(...parts:Uint8Array[])=>{
  const result=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;
  for(const p of parts){result.set(p,at);at+=p.length;}return result;
};
const equal=(a:Uint8Array,b:Uint8Array)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function number(n:number){const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b;}
function* stringParts(s:string):Generator<string>{
  yield '"';
  for(let i=0;i<s.length;){
    let end=Math.min(i+16384,s.length);
    if(end<s.length && /[\uD800-\uDBFF]/.test(s[end-1]) && /[\uDC00-\uDFFF]/.test(s[end]))end--;
    yield JSON.stringify(s.slice(i,end)).slice(1,-1);i=end;
  }
  yield '"';
}
function* jsonParts(value:unknown):Generator<string>{
  if(typeof value==='string'){yield* stringParts(value);return;}
  if(Array.isArray(value)){
    yield '[';for(let i=0;i<value.length;i++){if(i)yield ',';yield* jsonParts(value[i]??null);}yield ']';return;
  }
  if(value && typeof value==='object'){
    yield '{';let first=true;
    for(const [k,v] of Object.entries(value)){
      if(v===undefined)continue;if(!first)yield ',';first=false;
      yield* stringParts(k);yield ':';yield* jsonParts(v);
    }yield '}';return;
  }
  yield JSON.stringify(value)??'null';
}
export function* backupPlainFrames(vault:VaultData):Generator<Uint8Array>{
  let frame=new Uint8Array(FRAME),used=0;
  for(const part of jsonParts(vault)){
    const bytes=enc.encode(part);let at=0;
    while(at<bytes.length){const n=Math.min(FRAME-used,bytes.length-at);
      frame.set(bytes.subarray(at,at+n),used);used+=n;at+=n;
      if(used===FRAME){yield frame;frame=new Uint8Array(FRAME);used=0;}
    }
  }
  if(used)yield frame.slice(0,used);
}
async function fileKey(master:CryptoKey,salt:Uint8Array):Promise<CryptoKey>{
  const raw=await crypto.subtle.exportKey('raw',master);
  try{
    const hk=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey']);
    return await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:salt as BufferSource,
      info:enc.encode('parola-file-v2')},hk,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }finally{new Uint8Array(raw).fill(0);}
}
function params(header:Uint8Array,index:number,flag:number,length:number){
  if(index>=0xffffffff)throw Error('Technische Segmentgrenze erreicht.');
  const iv=concat(new Uint8Array(8),number(index));
  return {name:'AES-GCM',iv:iv as BufferSource,
    additionalData:concat(header,number(index),new Uint8Array([flag]),number(length)) as BufferSource};
}
export async function* encryptBackupFrames(vault:VaultData,master:CryptoKey,salt:string,progress?:Progress,total?:number){
  const wrappingSalt=fromBase64(salt);
  if(wrappingSalt.length!==16)throw Error('Ungültiger Sicherungsschlüssel.');
  const random=crypto.getRandomValues(new Uint8Array(16)),header=concat(MAGIC,wrappingSalt,random);
  const key=await fileKey(master,random);let index=0,bytes=0;
  yield header;
  for(const plain of backupPlainFrames(vault)){
    const length=plain.length+16;
    const sealed=new Uint8Array(await crypto.subtle.encrypt(params(header,index++,0,length),key,plain as BufferSource));
    yield concat(number(length),new Uint8Array([0]),sealed);
    bytes+=plain.length;progress?.({phase:'encrypt',bytes,total});
  }
  const end=new Uint8Array(await crypto.subtle.encrypt(params(header,index,1,16),key,new Uint8Array()));
  yield concat(number(16),new Uint8Array([1]),end);
}
export interface ByteReader {read(max:number):Promise<Uint8Array>;}
export function fileReader(file:Blob):ByteReader{
  let offset=0;
  return {async read(max){const data=new Uint8Array(await file.slice(offset,offset+max).arrayBuffer());offset+=data.length;return data;}};
}
function buffered(source:ByteReader){
  let pending=new Uint8Array();
  return async(n:number)=>{
    const parts:Uint8Array[]=[];let count=0;
    while(count<n){
      if(!pending.length){pending=new Uint8Array(await source.read(Math.max(1,n-count)));if(!pending.length)break;}
      const take=Math.min(n-count,pending.length);parts.push(pending.subarray(0,take));pending=pending.subarray(take);count+=take;
    }
    return concat(...parts);
  };
}
export async function isStreamBackup(file:Blob):Promise<boolean>{
  return equal(new Uint8Array(await file.slice(0,MAGIC.length).arrayBuffer()),MAGIC);
}
export async function* decryptBackupFrames(source:ByteReader,master:CryptoKey,progress?:Progress,total?:number){
  const read=buffered(source),header=await read(HEADER);
  if(header.length!==HEADER || !equal(header.subarray(0,MAGIC.length),MAGIC))throw Error('Ungültiges Sicherungsformat.');
  const key=await fileKey(master,header.subarray(24,40));let index=0,bytes=0;
  while(true){
    const prefix=await read(5);if(prefix.length!==5)throw Error('Sicherung unvollständig.');
    const length=new DataView(prefix.buffer,prefix.byteOffset,4).getUint32(0),flag=prefix[4];
    if(length<16||length>FRAME+16||flag>1||(flag===1&&length!==16)||(flag===0&&length===16))throw Error('Ungültiges Sicherungssegment.');
    const cipher=await read(length);if(cipher.length!==length)throw Error('Sicherung unvollständig.');
    const plain=new Uint8Array(await crypto.subtle.decrypt(params(header,index++,flag,length),key,cipher as BufferSource));
    if(flag===1){if((await read(1)).length)throw Error('Unerwartete Daten nach der Sicherung.');return;}
    bytes+=plain.length;progress?.({phase:'decrypt',bytes,total});yield plain;
  }
}
export async function readBackupFile(file:Blob,password:string,progress?:Progress):Promise<VaultData>{
  if(!await isStreamBackup(file)){
    // Legacy V1 is a single JSON/GCM envelope and necessarily needs one
    // whole-file decrypt. New exports always use bounded V2 frames.
    const envelope=parseEncryptedBackup(await file.text());
    return validateImportedVault(await decryptVault(envelope,await deriveVaultKey(password,envelope.salt)));
  }
  const header=new Uint8Array(await file.slice(0,HEADER).arrayBuffer());
  if(header.length!==HEADER)throw Error('Sicherung unvollständig.');
  const key=await deriveVaultKey(password,toBase64(header.subarray(8,24)));
  const decoder=new TextDecoder('utf-8',{fatal:true}),parser=new BackupJsonReader();
  for await(const plain of decryptBackupFrames(fileReader(file),key,progress,file.size))
    parser.feed(decoder.decode(plain,{stream:true}));
  parser.feed(decoder.decode());
  return validateImportedVault(parser.finish() as VaultData);
}
async function verifyStream(source:ByteReader,vault:VaultData,key:CryptoKey,progress?:Progress){
  const expected=backupPlainFrames(vault);let bytes=0;
  for await(const plain of decryptBackupFrames(source,key)){
    const next=expected.next();if(next.done || !equal(plain,next.value))throw Error('Sicherung stimmt nicht überein.');
    bytes+=plain.length;progress?.({phase:'verify',bytes});
  }
  if(!expected.next().done)throw Error('Sicherung unvollständig.');
}
type VerifyDocument=(source:ByteReader)=>Promise<void>;
async function saveFrames(filename:string,frames:AsyncIterable<Uint8Array>,verify?:VerifyDocument,expectedBytes?:number):Promise<boolean>{
  if(Capacitor.getPlatform()==='android'){
    const {session}=await native.beginStream({filename,expectedBytes});let finished=false,readSession:string|undefined;
    try{
      for await(const frame of frames){
        for(let at=0;at<frame.length;at+=256*1024)
          await native.appendStream({session,data:toBase64(frame.subarray(at,at+256*1024))});
      }
      await native.finishStream({session});finished=true;
      if(!verify)return false;
      try{readSession=(await native.reopenStream()).session;}
      catch{return false;}
      const id=readSession;
      await verify({async read(){const r=await native.readStream({session:id});return r.done?new Uint8Array():fromBase64(r.data);}});
      return true;
    }catch(error){
      if(!finished)try{await native.closeStream({session,abort:true});}catch{/* Preserve existing vault. */}
      throw error;
    }finally{
      if(readSession)try{await native.closeStream({session:readSession,abort:false});}catch{/* No data mutation. */}
    }
  }
  const parts:BlobPart[]=[];
  for await(const frame of frames)parts.push(new Uint8Array(frame).buffer);
  const blob=new Blob(parts,{type:'application/octet-stream'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),45000);}
  return false;
}
export async function saveStreamBackup(filename:string,vault:VaultData,key:CryptoKey,salt:string,progress?:Progress):Promise<boolean>{
  // Count with the same bounded serializer used for encryption. Each frame
  // adds a five-byte prefix and a sixteen-byte authentication tag.
  let total=0,count=0;
  for(const frame of backupPlainFrames(vault)){total+=frame.length;count++;}
  const expected=HEADER+total+21*(count+1);
  return saveFrames(filename,encryptBackupFrames(vault,key,salt,progress,total),source=>verifyStream(source,vault,key,progress),expected);
}
/** Preserve old encrypted envelopes even when the historical password is unavailable. */
export async function saveLegacyBackup(filename:string,envelope:EncryptedEnvelope):Promise<boolean>{
  const wrapper={format:'parola-encrypted-v1',exportedAt:new Date().toISOString(),vault:envelope};
  async function* frames(){
    const frame=new Uint8Array(FRAME);let used=0;
    for(const part of jsonParts(wrapper)){
      const bytes=enc.encode(part);let at=0;
      while(at<bytes.length){const n=Math.min(FRAME-used,bytes.length-at);
        frame.set(bytes.subarray(at,at+n),used);used+=n;at+=n;
        if(used===FRAME){yield frame.slice();used=0;}
      }
    }
    if(used)yield frame.slice(0,used);
  }
  return saveFrames(filename,frames(),async source=>{
    const read=buffered(source);
    for await(const expected of frames())if(!equal(await read(expected.length),expected))throw Error('Sicherung stimmt nicht überein.');
    if((await read(1)).length)throw Error('Unerwartete Daten nach der Sicherung.');
  });
}
