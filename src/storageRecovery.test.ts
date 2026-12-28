import {describe,it,expect,vi,afterEach} from 'vitest';
import {inspectLocalVault,replaceVaultWithVerifiedCloudCopy,listRecoveryCopies,readRecoveryCopy,readPreviousLocalVault,readLocalVault,writeLocalVault} from './storage';
import type {EncryptedEnvelope} from './crypto';

// A small asynchronous IndexedDB test double. Only synthetic envelopes are used.
function database(initial:Record<string,unknown>) {
  const records=new Map(Object.entries(initial));
  const makeTx=()=>{
    const working=new Map(records);
    let aborted=false;
    const tx={oncomplete:()=>{},onerror:()=>{},onabort:()=>{},error:null,
      abort:()=>{aborted=true;tx.onabort();},
      objectStore:()=>store};
    const request=(fn:()=>unknown)=>{
      const req={result:undefined as unknown,onsuccess:()=>{},onerror:()=>{}};
      queueMicrotask(()=>{req.result=fn();req.onsuccess();});
      return req;
    };
    const store={
      get:(key:string)=>request(()=>working.get(key)),
      getAllKeys:()=>request(()=>[...working.keys()]),
      put:(value:unknown,key:string)=>request(()=>{working.set(key,value);return key;}),
      delete:(key:string)=>request(()=>working.delete(key))
    };
    setTimeout(()=>{if(aborted)return;records.clear();for(const [k,v] of working)records.set(k,v);tx.oncomplete();},0);
    return tx;
  };
  const open=()=>{const req={result:{transaction:makeTx,close:()=>{}},onsuccess:()=>{},onerror:()=>{}};
    queueMicrotask(()=>req.onsuccess());return req;};
  vi.stubGlobal('indexedDB',{open});
  return records;
}
const env=(n:number):EncryptedEnvelope=>({v:1,iterations:600000,salt:'synthetic',nonce:String(n),ciphertext:'x'.repeat(24),updatedAt:n});
afterEach(()=>vi.unstubAllGlobals());
describe('storage recovery safety',()=>{
 it('distinguishes fresh, missing current with recovery, corrupt and existing',async()=>{
   database({});expect(await inspectLocalVault()).toBe('fresh');
   database({'snapshot:1234567890123':env(1)});expect(await inspectLocalVault()).toBe('recovery');
   database({current:{}});expect(await inspectLocalVault()).toBe('corrupt');
   database({current:env(2)});expect(await inspectLocalVault()).toBe('existing');
 });
 it('retains snapshots and earlier fallback across repeated restores',async()=>{
   const records=database({current:env(2),'previous-before-cloud-restore':env(1),'snapshot:1234567890123':env(1)});
   await replaceVaultWithVerifiedCloudCopy(env(3));
   expect(await readLocalVault()).toEqual(env(3));
   expect(await readPreviousLocalVault()).toEqual(env(2));
   const ids=await listRecoveryCopies();
   expect(ids).toHaveLength(1);
   expect(await readRecoveryCopy(ids[0])).toEqual(env(1));
   expect(records.get('snapshot:1234567890123')).toEqual(env(1));
   await replaceVaultWithVerifiedCloudCopy(env(4));
   expect(await listRecoveryCopies()).toHaveLength(2);
 });
 it('propagates storage failure instead of treating it as a fresh installation',async()=>{
   vi.stubGlobal('indexedDB',{open:()=>{throw new Error('quota');}});
   await expect(inspectLocalVault()).rejects.toThrow('quota');
 });
 it('rejects a stale write and retains the newer encrypted vault',async()=>{
   database({current:env(2)});
   await expect(writeLocalVault(env(3),env(1))).rejects.toThrow();
   expect(await readLocalVault()).toEqual(env(2));
   await writeLocalVault(env(3),env(2));
   expect(await readLocalVault()).toEqual(env(3));
 });
});
