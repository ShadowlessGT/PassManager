import {describe,it,expect} from 'vitest';
import {deriveVaultKey,newSalt,encryptVault} from './crypto';
import {blankEntry,newVault} from './types';
import {exportEncryptedBackup} from './vaultTransfer';
import {encryptBackupFrames,readBackupFile,decryptBackupFrames,fileReader} from './streamBackup';

async function blobFor(v:ReturnType<typeof newVault>,key:CryptoKey,salt:string){
  const parts:BlobPart[]=[];
  for await(const p of encryptBackupFrames(v,key,salt))parts.push(new Uint8Array(p).buffer);
  return new Blob(parts);
}
describe('P0.24 authenticated backup',()=>{
  it('preserves complete data across frame and unicode boundaries and reads legacy backups',async()=>{
    const salt=newSalt(),key=await deriveVaultKey('synthetic only',salt);
    const v={...newVault(),entries:[{...blankEntry(),title:'Unicode 🔐',images:['data:image/png;base64,'+'A'.repeat(400000)],passwordHistory:[{value:'old',replacedAt:123}]}]};
    const blob=await blobFor(v,key,salt);
    expect(await readBackupFile(blob,'synthetic only')).toEqual(v);
    expect(await readBackupFile(new Blob([exportEncryptedBackup(await encryptVault(v,key,salt))]),'synthetic only')).toEqual(v);
    await expect(readBackupFile(blob,'wrong')).rejects.toThrow();
  });
  it('rejects corruption, truncation, appended bytes and reordered segments',async()=>{
    const salt=newSalt(),key=await deriveVaultKey('synthetic only',salt);
    const blob=await blobFor({...newVault(),entries:[{...blankEntry(),images:['data:image/png;base64,'+'B'.repeat(500000)]}]},key,salt);
    const bytes=new Uint8Array(await blob.arrayBuffer()),changed=bytes.slice();changed[80]^=1;
    const reordered=new Uint8Array(bytes.length);const frame=192*1024+21;
    reordered.set(bytes.subarray(0,40));reordered.set(bytes.subarray(40+frame,40+2*frame),40);
    reordered.set(bytes.subarray(40,40+frame),40+frame);reordered.set(bytes.subarray(40+2*frame),40+2*frame);
    for(const bad of [new Blob([changed]),blob.slice(0,blob.size-1),new Blob([blob,'x']),new Blob([reordered])]){
      await expect(async()=>{for await(const _ of decryptBackupFrames(fileReader(bad),key))void _;}).rejects.toThrow();
    }
  });
});
