import { deriveObjectKey, deriveReadKeys, openSyncObject, openObject, sealObject, type ObjectContext, type ObjectKind, type SealedObject } from './incrementalCrypto';
import { sameValue } from './incrementalMerge';
import type { VaultData, VaultEntry, VaultCategory } from './types';

export type ObjectRef = {kind:ObjectKind; objectId:string; revision:string; parents:string[]};
export type SyncManifest = {schema:1; refs:Record<string,ObjectRef>; pages:Record<string,ObjectRef>};
type Attachment = {chunks:ObjectRef[]};
type EntryPayload = {entry:Omit<VaultEntry,'images'>; images:Attachment[]};
export type SyncSnapshot = {root:ObjectRef; manifest:SyncManifest; vault:VaultData; payloads:Record<string,EntryPayload>};
export type SyncPlan = {snapshot:SyncSnapshot; objects:SealedObject[]};
export type SyncIdentity = {uid:string; vaultId:string; master:CryptoKey;previousMasters?:CryptoKey[]};
const CHUNK=128_000; // ASCII data URLs are normally base64; bound by UTF-16 units before encryption.
const pageFor=(name:string)=>{
  let hash=2166136261;
  for(let n=0;n<name.length;n++)hash=Math.imul(hash^name.charCodeAt(n),16777619);
  return 'page-'+((hash>>>0)%32).toString(16).padStart(2,'0');
};
const keyOf=(r:Pick<ObjectRef,'kind'|'objectId'|'revision'>)=>`${r.kind}:${r.objectId}:${r.revision}`;
export const objectPath=keyOf;
const slot=(kind:ObjectKind,id:string)=>`${kind}:${id}`;
const context=(i:SyncIdentity,r:ObjectRef):ObjectContext=>({uid:i.uid,vaultId:i.vaultId,...r});
const ref=(kind:ObjectKind,objectId:string,parents:string[]=[]):ObjectRef=>({kind,objectId,revision:crypto.randomUUID(),parents});
function checkVault(v:VaultData):void {
  if(!v || v.version!==1 || !Array.isArray(v.entries))throw new Error('SYNC_EMPTY_OR_INVALID');
  const ids=[...v.entries.map(e=>e.id),...(v.categories??[]).map(c=>c.id)];
  if(ids.some(id=>typeof id!=='string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) || new Set(ids).size!==ids.length)throw new Error('SYNC_ID_INVALID');
}

/** Build immutable encrypted revisions. Existing objects and attachments are reused locally.
 * A plan is not committed until its root is activated with a server-side compare-and-swap. */
export async function planIncremental(identity:SyncIdentity,vault:VaultData,previous?:SyncSnapshot,
  approvedRemovals:{entries?:string[];categories?:string[]}={},rekey=false):Promise<SyncPlan> {
  checkVault(vault);
  if(!previous && !vault.entries.length)throw new Error('SYNC_EMPTY_OR_INVALID');
  const keys=new Map<ObjectKind,CryptoKey>(),objects:SealedObject[]=[];
  const put=async(kind:ObjectKind,id:string,value:unknown,old?:ObjectRef)=>{
    let key=keys.get(kind);
    if(!key){key=await deriveObjectKey(identity.master,identity.uid,identity.vaultId,kind);keys.set(kind,key);}
    const next=ref(kind,id,old?[old.revision]:[]);
    const json=JSON.stringify(value);
    if(new TextEncoder().encode(json).length>140000) {
      if(json.length>40_000_000)throw new Error('SYNC_OBJECT_TOO_LARGE');
      let fragmentKey=keys.get('fragment');
      if(!fragmentKey){fragmentKey=await deriveObjectKey(identity.master,identity.uid,identity.vaultId,'fragment');keys.set('fragment',fragmentKey);}
      const parts:ObjectRef[]=[];
      for(let n=0;n<json.length;n+=40_000) {
        const part=ref('fragment',crypto.randomUUID());
        objects.push(await sealObject({owner:next.revision,index:parts.length,text:json.slice(n,n+40_000)},fragmentKey,context(identity,part)));
        parts.push(part);
      }
      objects.push(await sealObject({__parolaParts:1,parts},key,context(identity,next)));
    } else objects.push(await sealObject(value,key,context(identity,next)));
    return next;
  };
  const refs:Record<string,ObjectRef>={...previous?.manifest.refs};
  const before=new Map(previous?.vault.entries.map(e=>[e.id,e]));
  const current=new Set(vault.entries.map(e=>e.id));
  for(const entry of vault.entries) {
    const name=slot('entry',entry.id),old=refs[name],prior=before.get(entry.id);
    if(!rekey && old && sameValue(prior,entry))continue;
    const images:Attachment[]=[];
    // Existing image references are recovered from the prior encrypted entry below.
    let priorPayload:EntryPayload|undefined;
    if(old && prior) {
      // The planner receives previously verified attachment references through the snapshot cache.
      priorPayload=previous?.payloads?.[entry.id];
    }
    for(const image of entry.images??[]) {
      const index=prior?.images?.indexOf(image)??-1;
      if(!rekey && index>=0 && priorPayload?.images[index]) {images.push(priorPayload.images[index]);continue;}
      const chunks:ObjectRef[]=[];
      for(let n=0;n<image.length;n+=CHUNK)chunks.push(await put('attachment',crypto.randomUUID(),image.slice(n,n+CHUNK)));
      if(!chunks.length)throw new Error('SYNC_ATTACHMENT_INVALID');
      images.push({chunks});
    }
    const {images:_images,...body}=entry;
    const payload={entry:body,images};
    refs[name]=await put('entry',entry.id,{deleted:false,payload},old);
  }
  for(const [id] of before)if(!current.has(id)) {
    if(!approvedRemovals.entries?.includes(id))throw new Error('SYNC_DELETE_NOT_CONFIRMED');
    const name=slot('entry',id);refs[name]=await put('entry',id,{deleted:true},refs[name]);
  }
  const priorCats=new Map(previous?.vault.categories?.map(c=>[c.id,c]));
  const cats=new Set((vault.categories??[]).map(c=>c.id));
  for(const cat of vault.categories??[]) {
    const name=slot('category',cat.id);
    if(rekey || !refs[name] || !sameValue(priorCats.get(cat.id),cat))refs[name]=await put('category',cat.id,{deleted:false,value:cat},refs[name]);
  }
  for(const [id] of priorCats)if(!cats.has(id)) {
    if(!approvedRemovals.categories?.includes(id))throw new Error('SYNC_DELETE_NOT_CONFIRMED');
    const name=slot('category',id);refs[name]=await put('category',id,{deleted:true},refs[name]);
  }
  const settings={backupSettings:vault.backupSettings,backupWithoutImages:vault.backupWithoutImages,
    entryOrder:vault.entries.map(e=>e.id),categoriesPresent:!!vault.categories,categoryOrder:(vault.categories??[]).map(c=>c.id)};
  const priorSettings={backupSettings:previous?.vault.backupSettings,backupWithoutImages:previous?.vault.backupWithoutImages,
    entryOrder:previous?.vault.entries.map(e=>e.id),categoriesPresent:!!previous?.vault.categories,categoryOrder:(previous?.vault.categories??[]).map(c=>c.id)};
  if(rekey)for(const [name,old] of Object.entries(refs)) {
    if((old.kind==='entry' && !current.has(old.objectId)) || (old.kind==='category' && !cats.has(old.objectId)))
      refs[name]=await put(old.kind,old.objectId,{deleted:true},old);
  }
  if(rekey || !previous || !sameValue(settings,priorSettings))refs['settings:root']=await put('settings','root',settings,refs['settings:root']);
  const pages:Record<string,ObjectRef>={};
  const buckets:Record<string,Record<string,ObjectRef>>={};
  for(const [name,r] of Object.entries(refs)) {const page=pageFor(name);(buckets[page]??={})[name]=r;}
  for(const [page,contents] of Object.entries(buckets)) {
    const old=previous?.manifest.pages[page];
    const oldContents=Object.fromEntries(Object.entries(previous?.manifest.refs??{}).filter(([name])=>pageFor(name)===page));
    pages[page]=!rekey && old && sameValue(oldContents,contents)?old:await put('manifest',page,contents,old);
  }
  const manifest:SyncManifest={schema:1,refs,pages};
  const root=await put('manifest','root',{schema:2,pages},previous?.root);
  // Re-open the newly sealed entry payloads to build the encrypted local cache without retaining clear attachments remotely.
  const payloads:Record<string,EntryPayload>={...previous?.payloads};
  for(const o of objects.filter(o=>o.context.kind==='entry')) {
    const c=o.context,key=keys.get('entry')!;
    const value=await openObject<{deleted:boolean;payload?:EntryPayload}>(o,key,c);
    if(value.deleted)delete payloads[c.objectId]; else if(value.payload)payloads[c.objectId]=value.payload;
  }
  return {snapshot:{root,manifest,vault,payloads},objects};
}

/** Fetch and authenticate every referenced object before exposing a restored checkpoint. */
export async function restoreIncremental(identity:SyncIdentity,root:ObjectRef,
  fetch:(ref:ObjectRef)=>Promise<SealedObject>,cached?:SyncSnapshot):Promise<SyncSnapshot> {
  const keys=new Map<ObjectKind,CryptoKey[]>();
  const raw=async<T>(r:ObjectRef):Promise<T>=>{
    let readKeys=keys.get(r.kind);
    if(!readKeys){readKeys=await deriveReadKeys(identity,r.kind);keys.set(r.kind,readKeys);}
    return openSyncObject<T>(await fetch(r),readKeys,context(identity,r));
  };
  const read=async<T>(r:ObjectRef):Promise<T>=>{
    const value=await raw<T & {__parolaParts?:number;parts?:ObjectRef[]}>(r);
    if(value && typeof value==='object' && value.__parolaParts===1) {
      if(!Array.isArray(value.parts) || value.parts.length>1000)throw new Error('SYNC_FRAGMENT_INVALID');
      const text:string[]=[];
      for(const part of value.parts) {
        if(part.kind!=='fragment')throw new Error('SYNC_FRAGMENT_INVALID');
        const piece=await raw<{owner:string;index:number;text:string}>(part);
        if(piece.owner!==r.revision || piece.index!==text.length || typeof piece.text!=='string' || piece.text.length>40_000)throw new Error('SYNC_FRAGMENT_INVALID');
        text.push(piece.text);
      }
      return JSON.parse(text.join('')) as T;
    }
    return value;
  };
  if(root.kind!=='manifest' || root.objectId!=='root')throw new Error('SYNC_ROOT_INVALID');
  const header=await read<{schema:number;pages:Record<string,ObjectRef>}>(root);
  if(header.schema!==2 || !header.pages || typeof header.pages!=='object' || Object.keys(header.pages).length>32)throw new Error('SYNC_MANIFEST_INVALID');
  const refs:Record<string,ObjectRef>={};
  for(const [page,r] of Object.entries(header.pages)) {
    if(!/^page-[0-9a-f]{2}$/.test(page) || r.kind!=='manifest' || r.objectId!==page)throw new Error('SYNC_MANIFEST_INVALID');
    const contents=cached && sameValue(cached.manifest.pages[page],r)
      ?Object.fromEntries(Object.entries(cached.manifest.refs).filter(([name])=>pageFor(name)===page))
      :await read<Record<string,ObjectRef>>(r);
    for(const [name,ref] of Object.entries(contents)) {
      if(pageFor(name)!==page || Object.hasOwn(refs,name))throw new Error('SYNC_MANIFEST_INVALID');
      refs[name]=ref;
    }
  }
  const manifest:SyncManifest={schema:1,refs,pages:header.pages};
  const vault:VaultData={version:1,entries:[],categories:[]},payloads:Record<string,EntryPayload>={};
  const cachedEntries=new Map(cached?.vault.entries.map(e=>[e.id,e]));
  const cachedCategories=new Map(cached?.vault.categories?.map(c=>[c.id,c]));
  const cachedImages=new Map<string,string>();
  for(const entry of cached?.vault.entries??[]) {
    const images=cached?.payloads[entry.id]?.images??[];
    images.forEach((image,index)=>cachedImages.set(JSON.stringify(image.chunks),entry.images[index]));
  }
  let ordering:{entryOrder:string[];categoryOrder:string[];categoriesPresent:boolean}|undefined;
  for(const [name,r] of Object.entries(manifest.refs)) {
    if(name!==slot(r.kind,r.objectId))throw new Error('SYNC_REFERENCE_INVALID');
    const unchanged=cached && sameValue(cached.manifest.refs[name],r);
    if(r.kind==='entry') {
      if(unchanged) {
        const entry=cachedEntries.get(r.objectId),payload=cached.payloads[r.objectId];
        if(entry && payload){vault.entries.push(entry);payloads[r.objectId]=payload;}
        continue;
      }
      const value=await read<{deleted:boolean;payload?:EntryPayload}>(r);
      if(value.deleted)continue;
      if(!value.payload || value.payload.entry.id!==r.objectId || !Array.isArray(value.payload.images))throw new Error('SYNC_ENTRY_INVALID');
      const images:string[]=[];
      for(const attachment of value.payload.images) {
        const existing=cachedImages.get(JSON.stringify(attachment.chunks));
        if(existing!==undefined){images.push(existing);continue;}
        const parts:string[]=[];
        for(const chunk of attachment.chunks) {
          if(chunk.kind!=='attachment')throw new Error('SYNC_ATTACHMENT_INVALID');
          const part=await read<string>(chunk);
          if(typeof part!=='string' || part.length>CHUNK)throw new Error('SYNC_ATTACHMENT_INVALID');
          parts.push(part);
        }
        images.push(parts.join(''));
      }
      payloads[r.objectId]=value.payload;
      vault.entries.push({...value.payload.entry,images});
    } else if(r.kind==='category') {
      if(unchanged){const category=cachedCategories.get(r.objectId);if(category)vault.categories!.push(category);continue;}
      const value=await read<{deleted:boolean;value?:VaultCategory}>(r);
      if(!value.deleted){if(value.value?.id!==r.objectId)throw new Error('SYNC_CATEGORY_INVALID');vault.categories!.push(value.value);}
    } else if(r.kind==='settings' && r.objectId==='root') {
      if(unchanged && cached) {
        ordering={entryOrder:cached.vault.entries.map(e=>e.id),categoryOrder:(cached.vault.categories??[]).map(c=>c.id),categoriesPresent:!!cached.vault.categories};
        vault.backupSettings=cached.vault.backupSettings;vault.backupWithoutImages=cached.vault.backupWithoutImages;
        continue;
      }
      const settings=await read<{backupSettings?:VaultData['backupSettings'];backupWithoutImages?:true;entryOrder:string[];categoryOrder:string[];categoriesPresent:boolean}>(r);
      vault.backupSettings=settings.backupSettings; vault.backupWithoutImages=settings.backupWithoutImages; ordering=settings;
    }
    else throw new Error('SYNC_REFERENCE_INVALID');
  }
  if(!ordering || !Array.isArray(ordering.entryOrder) || !Array.isArray(ordering.categoryOrder))throw new Error('SYNC_ORDER_INVALID');
  const order=<T extends {id:string}>(items:T[],ids:string[]):T[]=>{
    const map=new Map(items.map(x=>[x.id,x]));
    if(map.size!==ids.length || new Set(ids).size!==ids.length || ids.some(id=>!map.has(id)))throw new Error('SYNC_ORDER_INVALID');
    return ids.map(id=>map.get(id)!);
  };
  vault.entries=order(vault.entries,ordering.entryOrder);
  vault.categories=ordering.categoriesPresent?order(vault.categories??[],ordering.categoryOrder):undefined;
  checkVault(vault);
  return {root,manifest,vault,payloads};
}
