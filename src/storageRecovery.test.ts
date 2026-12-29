import {describe,it,expect,vi,afterEach} from 'vitest';
import {inspectLocalVault,replaceVaultWithVerifiedCloudCopy,listRecoveryCopies,readRecoveryCopy,readPreviousLocalVault,readLocalVault,writeLocalVault} from './storage';
import type {EncryptedEnvelope} from './crypto';
import {encryptVault,decryptVault,deriveVaultKey,newSalt} from './crypto';
import {newVault,blankEntry} from './types';
import {createLocalVault} from './storage';

// A small asynchronous IndexedDB test double. Only synthetic envelopes are used.
function database(initial:Record<string,unknown>) {
  const records=new Map(Object.entries(initial));
  const makeTx=()=>{
    const working=new Map(records);
    let aborted=false;
    const tx={durability:'strict',oncomplete:()=>{},onerror:()=>{},onabort:()=>{},error:null,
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
      count:()=>request(()=>working.size),
      add:(value:unknown,key:string)=>request(()=>{if(working.has(key))throw Error('duplicate');working.set(key,value);return key;}),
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
 it('rejects a restore over a concurrently changed vault',async()=>{
   const records=database({current:env(2)});
   await expect(replaceVaultWithVerifiedCloudCopy(env(3),env(1))).rejects.toThrow();
   expect(records.get('current')).toEqual(env(2));
 });
 it('replays the reported legacy incident with synthetic encrypted data',async()=>{
   const salt=newSalt(), key=await deriveVaultKey('synthetic original password',salt);
   const original={...newVault(),entries:[{...blankEntry(),title:'Synthetic entry',password:'dummy'}]};
   const full=await encryptVault(original,key,salt);
   const empty=await encryptVault(newVault(),key,salt);
   const records=database({current:full,'snapshot:1234567890123':full});
   // Legacy startup treated an unavailable store as a first installation.
   vi.stubGlobal('indexedDB',{open:()=>{throw Error('simulated storage failure');}});
   await expect(inspectLocalVault()).rejects.toThrow();
   // Replay the legacy overwrite once the store becomes available.
   records.set('current',empty);
   database(Object.fromEntries(records));
   expect((await decryptVault((await readLocalVault())!,key)).entries).toHaveLength(0);
   const {readLocalSnapshot}=await import('./storage');
   const snapshot=(await readLocalSnapshot('snapshot:1234567890123'))!;
   await replaceVaultWithVerifiedCloudCopy(snapshot);
   expect((await decryptVault((await readLocalVault())!,key)).entries).toEqual(original.entries);
 });
 it('blocks setup when only a recovery point remains',async()=>{
   database({'snapshot:1234567890123':env(1)});
   await expect(createLocalVault(env(2))).rejects.toThrow();
   expect(await inspectLocalVault()).toBe('recovery');
 });
});

describe('durable vault revisions',()=>{
 it('creates an explicitly separate import vault without losing prior records',async()=>{
   const {createSeparateImportVault}=await import('./storage');
   const records=database({current:env(1),'snapshot:1234567890123':env(1),'vault-meta:active':{revision:1}});
   await expect(createSeparateImportVault(env(2),env(9))).rejects.toThrow();
   expect(records.get('current')).toEqual(env(1));
   await createSeparateImportVault(env(2),env(1));
   expect(records.get('current')).toEqual(env(2));
   expect(records.get('snapshot:1234567890123')).toEqual(env(1));
   expect([...records.entries()].some(([k,v])=>k.startsWith('recovery:')&&v===records.get('current'))).toBe(false);
   expect([...records.entries()].filter(([k])=>k.startsWith('recovery:')).map(([,v])=>v)).toEqual([env(1)]);
   expect([...records.keys()].some(k=>k.startsWith('vault-meta:archive:'))).toBe(true);
 });
 it('never prunes historical snapshots when saving a new one',async()=>{
   const {saveLocalSnapshot}=await import('./storage');
   const records=database({current:env(2),'snapshot:1234567890123':env(1)});
   expect(await saveLocalSnapshot(env(2),1,0,1234567890999)).toBe(true);
   expect(records.get('snapshot:1234567890123')).toEqual(env(1));
   expect(records.get('snapshot:1234567890999')).toEqual(env(2));
 });
 it('preserves the previous encrypted revision on every write',async()=>{
   const records=database({current:env(1)});
   await writeLocalVault(env(2),env(1));
   expect(records.get('current')).toEqual(env(2));
   expect([...records.entries()].filter(([k])=>k.startsWith('recovery:')).map(([,v])=>v)).toEqual([env(1)]);
 });
 it('rejects writes without an expected revision',async()=>{
   const records=database({current:env(1)});
   await expect(writeLocalVault(env(2))).rejects.toThrow();
   expect(records.get('current')).toEqual(env(1));
 });
 it('preserves earlier password generations during rotation',async()=>{
   const {replaceVaultAfterPasswordChange}=await import('./storage');
   const records=database({current:env(1),'snapshot:1234567890123':env(1)});
   await replaceVaultAfterPasswordChange(env(2),env(1));
   expect(records.get('current')).toEqual(env(2));
   expect(records.get('snapshot:1234567890123')).toEqual(env(1));
   expect([...records.entries()].filter(([k])=>k.startsWith('recovery:')).map(([,v])=>v)).toEqual([env(1)]);
 });
});

describe('encrypted cloud outbox',()=>{
  it('keeps every offline revision and refuses an unqueued write when full',async()=>{
    const {readPendingCloud,acknowledgePendingCloud}=await import('./storage');
    const records=database({current:env(1)});
    const jobs=[];
    for(let i=2;i<=33;i++){
      const job={uid:'owner',envelope:env(i),sourceNonce:env(i).nonce,expectedRevision:null,count:1};
      jobs.push(job);await writeLocalVault(env(i),env(i-1),job);
    }
    const head=await readPendingCloud('owner');
    expect(head?.envelope).toEqual(env(2));
    expect(head?.latestSourceNonce).toBe(env(33).nonce);
    await expect(writeLocalVault(env(34),env(33),{...jobs[0],envelope:env(34),sourceNonce:env(34).nonce})).rejects.toThrow('Warteschlange voll');
    expect(records.get('current')).toEqual(env(33));
    await acknowledgePendingCloud(jobs[0],'confirmed');
    expect((await readPendingCloud('owner'))?.envelope).toEqual(env(3));
  });
 it('queues an initial backup only for the unchanged local revision',async()=>{
   const {queuePendingCloud,readPendingCloud}=await import('./storage');
   database({current:env(2)});
   const pending={uid:'synthetic-owner',envelope:env(3),expectedRevision:null,count:1,sourceNonce:env(2).nonce};
   await expect(queuePendingCloud({...pending,sourceNonce:env(1).nonce})).rejects.toThrow();
   expect(await readPendingCloud(pending.uid)).toBeNull();
   await queuePendingCloud(pending);
   expect(await readPendingCloud(pending.uid)).toEqual(pending);
 });
 it('commits the pending upload with the local revision and acknowledges only the matching upload',async()=>{
   const {readPendingCloud,acknowledgePendingCloud}=await import('./storage');
   const records=database({current:env(1)});
   const first={uid:'synthetic-owner',envelope:env(2),expectedRevision:'remote:1',count:1};
   await writeLocalVault(env(2),env(1),first);
   expect(await readPendingCloud(first.uid)).toEqual(first);
   const newer={...first,envelope:env(3)};
   await writeLocalVault(env(3),env(2),newer);
   await acknowledgePendingCloud(first,'remote:2');
   expect(await readPendingCloud(first.uid)).toEqual({...newer,expectedRevision:'remote:2'});
   await acknowledgePendingCloud({...newer,expectedRevision:'remote:2'},'remote:3');
   expect(await readPendingCloud(first.uid)).toBeNull();
   expect(records.get('current')).toEqual(env(3));
 });
 it('does not enqueue a conflicting local write',async()=>{
   const {readPendingCloud}=await import('./storage');
   database({current:env(2)});
   await expect(writeLocalVault(env(3),env(1),{uid:'synthetic-owner',envelope:env(3),expectedRevision:'remote:1',count:1})).rejects.toThrow();
   expect(await readPendingCloud('synthetic-owner')).toBeNull();
 });
});

describe('generation metadata',()=>{
 it('refuses to advance a damaged active pointer',async()=>{
   const records=database({current:env(1),'vault-meta:active':{format:'parola-encrypted-v1',revision:4,vaultId:'v',generationId:'g',sha256:'damaged'}});
   await expect(writeLocalVault(env(2),env(1))).rejects.toThrow();
   expect(records.get('current')).toEqual(env(1));
   expect(records.get('vault-meta:active')).toMatchObject({revision:4,sha256:'damaged'});
 });
 it('chains revisions and detects a mismatched active digest',async()=>{
   const records=database({current:env(1)});
   const {inspectLocalVault,listStoredGenerations,readStoredGeneration}=await import('./storage');
   await writeLocalVault(env(2),env(1));
   const first=records.get('vault-meta:active') as {vaultId:string;generationId:string;revision:number};
   await writeLocalVault(env(3),env(2));
   const second=records.get('vault-meta:active') as typeof first & {previousId:string};
   expect(second.vaultId).toBe(first.vaultId);
   expect(second.previousId).toBe(first.generationId);
   expect(second.revision).toBe(2);
   expect(await listStoredGenerations()).toHaveLength(2);
   expect(await readStoredGeneration('generation:'+first.generationId)).toEqual(env(2));
   records.set('vault-meta:active',{...second,sha256:'invalid'});
   expect(await inspectLocalVault()).toBe('corrupt');
 });
});
