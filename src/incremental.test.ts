import {describe,expect,it} from 'vitest';
import {deriveVaultKey,newSalt} from './crypto';
import {deriveObjectKey,openObject,sealObject} from './incrementalCrypto';
import {mergeRecord} from './incrementalMerge';
import {reconcileVault,resolveVaultConflicts} from './incrementalReconcile';
import {objectPath,planIncremental,restoreIncremental,type ObjectRef,type SyncIdentity} from './incrementalVault';
import {prepareSync,sendSyncPlan,runIncrementalSync,resolveIncrementalSync,syncSingleEntry,type DurableState,type SyncPersistence} from './incrementalSync';
import type {SealedObject} from './incrementalCrypto';
import {createSyncKey,wrapSyncKey,unwrapSyncKey,wrapRotatedSyncKey,unwrapSyncKeyChain} from './incrementalKeyring';
import type {IncrementalTransport,IncrementalHead} from './incrementalTransport';
import {blankEntry,newVault} from './types';
import {markIncrementalHistory} from './incrementalGc';

async function fixture(){
  const master=await deriveVaultKey('synthetic master password for tests',newSalt());
  const identity:SyncIdentity={uid:'test-user',vaultId:crypto.randomUUID(),master};
  const vault=newVault();vault.entries=[{...blankEntry(),title:'Synthetic A',password:'secret A',images:['data:image/png;base64,'+'A'.repeat(300000)]},
    {...blankEntry(),title:'Synthetic B',password:'secret B'}];
  return {identity,vault};
}
class MemoryTransport implements IncrementalTransport {
  objects=new Map<string,SealedObject>();current:IncrementalHead|null=null;reads=0;writes=0;
  async head(){return this.current;}
  async fetch(r:ObjectRef){this.reads++;const o=this.objects.get(r.revision);if(!o || objectPath({...o.context})!==objectPath(r))throw Error('missing');return o;}
  async fetchRevision(id:string){const o=this.objects.get(id);if(!o)throw Error('missing');return o;}
  async stage(o:SealedObject){const old=this.objects.get(o.context.revision);if(old && JSON.stringify(old)!==JSON.stringify(o))throw Error('collision');
    if(!old){this.objects.set(o.context.revision,o);this.writes++;}}
  async activate(root:ObjectRef,expected:string|null){if(this.current?.root.revision===root.revision)return this.current.sequence;
    if((this.current?.root.revision??null)!==expected)throw Error('conflict');
    const sequence=(this.current?.sequence??0)+1;this.current={vaultId:'test',keyId:'key',root,sequence,deviceId:'device'};return sequence;}
}

describe('incremental encrypted vault',()=>{
  it('recovers an interrupted offline plan after another device rotates keys',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();let local=structuredClone(vault);
    const initial=await planIncremental(identity,vault);await sendSyncPlan(t,initial,null,null);
    local.entries[0].notes='offline edit';
    const pending=await planIncremental(identity,local,initial.snapshot);
    let state:DurableState={base:initial.snapshot,sequence:1,pending,expected:initial.snapshot.root.revision,baseline:null,before:vault};
    const next={...identity,master:await createSyncKey(),previousMasters:[identity.master]};
    const rotation=await planIncremental(next,vault,initial.snapshot,{},true);
    await sendSyncPlan(t,rotation,initial.snapshot.root.revision,null);
    let oldKey=true,revision='r1';
    const p:SyncPersistence={async read(){return {state,revision,oldKey};},async write(s,expected){
      if(expected!==revision)throw Error('conflict');state=s;oldKey=false;return revision=crypto.randomUUID();},
      async local(){return structuredClone(local);},async replaceLocal(expected,value){expect(local).toEqual(expected);local=structuredClone(value);}};
    expect((await runIncrementalSync(next,t,p)).status).toBe('synced');
    expect(state.recovery?.length).toBe(1);
    expect((await restoreIncremental(next,(await t.head())!.root,r=>t.fetch(r))).vault.entries[0].notes).toBe('offline edit');
    await expect(restoreIncremental(identity,(await t.head())!.root,r=>t.fetch(r))).rejects.toThrow();
  });
  it('rotates data keys and all live attachments while retaining authenticated historical access',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();
    const first=await planIncremental(identity,vault);await sendSyncPlan(t,first,null,null);
    const salt=newSalt(),wrapping=await deriveVaultKey('new synthetic password',salt),next=await createSyncKey();
    const old=await wrapSyncKey(identity.master,wrapping,identity.uid,identity.vaultId,'old',salt);
    const envelope=await wrapRotatedSyncKey(next,wrapping,identity.master,identity.uid,identity.vaultId,'next','old',salt);
    const keys=await unwrapSyncKeyChain(envelope,wrapping,identity.uid,identity.vaultId,'next',async()=>old);
    const rotated={...identity,...keys},plan=await planIncremental(rotated,vault,first.snapshot,{},true);
    expect(plan.objects.filter(o=>o.context.kind==='attachment').length).toBeGreaterThan(0);
    await sendSyncPlan(t,plan,first.snapshot.root.revision,null);
    expect((await restoreIncremental(rotated,first.snapshot.root,r=>t.fetch(r))).vault.entries).toEqual(vault.entries);
    expect((await restoreIncremental(rotated,plan.snapshot.root,r=>t.fetch(r))).vault.entries).toEqual(vault.entries);
    await expect(restoreIncremental(identity,plan.snapshot.root,r=>t.fetch(r))).rejects.toThrow();
    await expect(unwrapSyncKeyChain({...envelope,previous:{...envelope.previous!,keyId:'other'}},wrapping,identity.uid,identity.vaultId,'next',async()=>old)).rejects.toThrow();
  });
  it('marks historical attachments and pending recovery plans; aborts on missing history',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();
    const first=await planIncremental(identity,vault);await sendSyncPlan(t,first,null,null);
    const changed=structuredClone(vault);changed.entries[0].images=[];
    const second=await planIncremental(identity,changed,first.snapshot);await sendSyncPlan(t,second,first.snapshot.root.revision,null);
    const pending=await planIncremental(identity,{...changed,entries:changed.entries.slice(0,1)},second.snapshot,{entries:[changed.entries[1].id]});
    const state:DurableState={base:second.snapshot,sequence:2,pending,expected:second.snapshot.root.revision,baseline:null,before:changed};
    const marked=await markIncrementalHistory(identity,[first.snapshot.root,second.snapshot.root],t,state);
    for(const o of [...first.objects,...second.objects,...pending.objects])expect(marked.has(o.context.revision)).toBe(true);
    const attachment=first.objects.find(o=>o.context.kind==='attachment')!;t.objects.delete(attachment.context.revision);
    await expect(markIncrementalHistory(identity,[first.snapshot.root,second.snapshot.root],t,state)).rejects.toThrow();
  });
  it('rewraps a data key under a new password without reencrypting vault objects',async()=>{
    const salt=newSalt(),newSaltValue=newSalt();
    const old=await deriveVaultKey('synthetic old password',salt),next=await deriveVaultKey('synthetic new password',newSaltValue);
    const key=await createSyncKey(),first=await wrapSyncKey(key,old,'user','vault','key1',salt);
    const restored=await unwrapSyncKey(first,old,'user','vault','key1');
    const second=await wrapSyncKey(restored,next,'user','vault','key2',newSaltValue);
    const rewrapped=await unwrapSyncKey(second,next,'user','vault','key2');
    const ctx={uid:'user',vaultId:'vault',kind:'entry' as const,objectId:'entry',revision:'rev',parents:[]};
    const a=await deriveObjectKey(key,'user','vault','entry'),b=await deriveObjectKey(rewrapped,'user','vault','entry');
    expect(await openObject(await sealObject('synthetic',a,ctx),b,ctx)).toBe('synthetic');
    await expect(unwrapSyncKey(second,old,'user','vault','key2')).rejects.toThrow();
    await expect(unwrapSyncKey(second,next,'other','vault','key2')).rejects.toThrow();
  });
  it('binds ciphertext to owner, object, revision, parents and purpose',async()=>{
    const {identity}=await fixture();const key=await deriveObjectKey(identity.master,identity.uid,identity.vaultId,'entry');
    const ctx={uid:identity.uid,vaultId:identity.vaultId,kind:'entry' as const,objectId:'entry1',revision:'rev1',parents:[]};
    const a=await sealObject({password:'synthetic'},key,ctx),b=await sealObject({password:'synthetic'},key,ctx);
    expect(a.nonce).not.toBe(b.nonce);expect(await openObject(a,key,ctx)).toEqual({password:'synthetic'});
    await expect(openObject(a,key,{...ctx,objectId:'entry2'})).rejects.toThrow();
    await expect(openObject({...a,context:{...ctx,revision:'rev2'}},key,{...ctx,revision:'rev2'})).rejects.toThrow();
    const other=await deriveObjectKey(identity.master,identity.uid,identity.vaultId,'attachment');
    await expect(openObject(a,other,ctx)).rejects.toThrow();
  });
  it('round trips all content and reuses unchanged attachment and entry revisions',async()=>{
    const {identity,vault}=await fixture(),transport=new MemoryTransport();
    const initial=await planIncremental(identity,vault);await sendSyncPlan(transport,initial,null,null);
    const restored=await restoreIncremental(identity,initial.snapshot.root,r=>transport.fetch(r));
    expect(JSON.parse(JSON.stringify(restored.vault))).toEqual(vault);
    const changed=structuredClone(vault);changed.entries[0].password='changed';
    const update=await planIncremental(identity,changed,restored);
    expect(update.objects.map(o=>o.context.kind).sort()).toEqual(['entry','manifest','manifest']);
    const before=transport.writes;await sendSyncPlan(transport,update,initial.snapshot.root.revision,null);
    expect(transport.writes-before).toBe(3);
    const reads=transport.reads;const again=await restoreIncremental(identity,update.snapshot.root,r=>transport.fetch(r),restored);
    expect(again.vault.entries).toEqual(changed.entries);expect(transport.reads-reads).toBe(3);
  });
  it('rejects unconfirmed deletion and corrupted or missing attachment',async()=>{
    const {identity,vault}=await fixture(),transport=new MemoryTransport(),plan=await planIncremental(identity,vault);
    await sendSyncPlan(transport,plan,null,null);
    const empty={...vault,entries:[]};
    await expect(planIncremental(identity,empty,plan.snapshot)).rejects.toThrow('SYNC_DELETE_NOT_CONFIRMED');
    const deletion=await planIncremental(identity,empty,plan.snapshot,{entries:vault.entries.map(e=>e.id)});
    await sendSyncPlan(transport,deletion,plan.snapshot.root.revision,null);
    expect((await restoreIncremental(identity,deletion.snapshot.root,r=>transport.fetch(r))).vault.entries).toEqual([]);
    const part=plan.objects.find(o=>o.context.kind==='attachment')!;transport.objects.delete(part.context.revision);
    await expect(restoreIncremental(identity,plan.snapshot.root,r=>transport.fetch(r))).rejects.toThrow();
  });
  it('fragments oversized Unicode fields and authenticates each fragment',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();
    vault.entries[1].notes='🔐'.repeat(90000);
    const plan=await planIncremental(identity,vault);await sendSyncPlan(t,plan,null,null,identity);
    expect(plan.objects.some(o=>o.context.kind==='fragment')).toBe(true);
    expect((await restoreIncremental(identity,plan.snapshot.root,r=>t.fetch(r))).vault.entries).toEqual(vault.entries);
    const part=plan.objects.find(o=>o.context.kind==='fragment')!;
    t.objects.set(part.context.revision,{...part,ciphertext:part.ciphertext.slice(0,-4)+'AAAA'});
    await expect(restoreIncremental(identity,plan.snapshot.root,r=>t.fetch(r))).rejects.toThrow();
  });
  it('retries exact objects and refuses concurrent activation',async()=>{
    const {identity,vault}=await fixture(),transport=new MemoryTransport(),initial=await planIncremental(identity,vault);
    await sendSyncPlan(transport,initial,null,null);const count=transport.writes;
    await sendSyncPlan(transport,initial,null,null);expect(transport.writes).toBe(count);
    const a=structuredClone(vault),b=structuredClone(vault);a.entries[0].notes='A';b.entries[1].notes='B';
    const pa=await planIncremental(identity,a,initial.snapshot),pb=await planIncremental(identity,b,initial.snapshot);
    await sendSyncPlan(transport,pa,initial.snapshot.root.revision,null);
    await expect(sendSyncPlan(transport,pb,initial.snapshot.root.revision,null)).rejects.toThrow('conflict');
    const merged=await prepareSync(identity,transport,initial.snapshot,b);
    expect(merged.status).toBe('ready');if(merged.status==='ready'){
      expect(merged.local.entries.map(e=>e.notes)).toEqual(['A','B']);
      await sendSyncPlan(transport,merged.plan,merged.expected,null);
      expect((await restoreIncremental(identity,merged.plan.snapshot.root,r=>transport.fetch(r))).vault.entries).toEqual(merged.local.entries);
    }
  });
  it('rejects a rolled-back head',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport(),a=await planIncremental(identity,vault);
    await sendSyncPlan(t,a,null,null);const v=structuredClone(vault);v.entries[0].notes='new';
    const b=await planIncremental(identity,v,a.snapshot);await sendSyncPlan(t,b,a.snapshot.root.revision,null);
    t.current={vaultId:identity.vaultId,keyId:'key',root:a.snapshot.root,sequence:1,deviceId:'old'};
    await expect(prepareSync(identity,t,b.snapshot,v)).rejects.toThrow('SYNC_HEAD_ROLLBACK');
  });
  it('resumes a durable plan after interrupted upload and resolves a password conflict explicitly',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();let local=structuredClone(vault);
    let state:DurableState|null=null,revision:string|null=null;
    const p:SyncPersistence={async read(){return state&&revision?{state,revision}:null;},
      async write(next,expected){if(expected!==revision)throw Error('local conflict');state=structuredClone(next);return revision=crypto.randomUUID();},
      async local(){return structuredClone(local);},async replaceLocal(expected,next){expect(local).toEqual(expected);local=structuredClone(next);}};
    await expect(runIncrementalSync(identity,t,p)).rejects.toThrow('SYNC_MIGRATION_CONSENT_REQUIRED');
    const original=t.stage.bind(t);let interrupt=true;
    t.stage=async o=>{await original(o);if(interrupt){interrupt=false;throw Error('network');}};
    await expect(runIncrementalSync(identity,t,p,{initial:{baseline:null,verified:true,externalBackupConfirmed:true}})).rejects.toThrow('network');
    expect((await p.read())?.state.pending).toBeTruthy();
    expect(await runIncrementalSync(identity,t,p)).toEqual({status:'synced',sequence:1});
    const base=(await p.read())!.state.base!;
    const remote=structuredClone(vault);remote.entries[0].password='remote';
    const remotePlan=await planIncremental(identity,remote,base);await sendSyncPlan(t,remotePlan,base.root.revision,null);
    local.entries[0].password='local';const result=await runIncrementalSync(identity,t,p);
    expect(result.status).toBe('conflict');
    if(result.status==='conflict') {
      const choice=`entry:${local.entries[0].id}:password`;
      expect(()=>resolveVaultConflicts(result.preview,result.conflicts,{})).toThrow('SYNC_DECISION_REQUIRED');
      expect(await resolveIncrementalSync(identity,t,p,local,remotePlan.snapshot.root.revision,{[choice]:'remote'})).toEqual({status:'synced',sequence:3});
      expect(local.entries[0].password).toBe('remote');
    }
  });
  it('uploads only the selected entry while retaining other local changes',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();let local=structuredClone(vault);
    let state:DurableState|null=null,revision:string|null=null;
    const p:SyncPersistence={async read(){return state&&revision?{state,revision}:null;},
      async write(next,expected){if(expected!==revision)throw Error('conflict');state=structuredClone(next);return revision=crypto.randomUUID();},
      async local(){return structuredClone(local);},async replaceLocal(_expected,next){local=structuredClone(next);}};
    await runIncrementalSync(identity,t,p,{initial:{baseline:null,verified:true,externalBackupConfirmed:true}});
    local.entries[0].password='selected';local.entries[1].password='private local';
    await syncSingleEntry(identity,t,p,local.entries[0].id);
    const head=await t.head(),remote=await restoreIncremental(identity,head!.root,r=>t.fetch(r));
    expect(remote.vault.entries.map(e=>e.password)).toEqual(['selected','secret B']);
    expect(local.entries[1].password).toBe('private local');
    await runIncrementalSync(identity,t,p);
    expect((await restoreIncremental(identity,(await t.head())!.root,r=>t.fetch(r))).vault.entries[1].password).toBe('private local');
  });
  it('archives an interrupted plan before replanning changed local data',async()=>{
    const {identity,vault}=await fixture(),t=new MemoryTransport();let local=structuredClone(vault);
    let state:DurableState|null=null,revision:string|null=null;
    const p:SyncPersistence={async read(){return state&&revision?{state,revision}:null;},
      async write(next,expected){if(expected!==revision)throw Error('conflict');state=structuredClone(next);return revision=crypto.randomUUID();},
      async local(){return structuredClone(local);},async replaceLocal(_expected,next){local=structuredClone(next);}};
    await runIncrementalSync(identity,t,p,{initial:{baseline:null,verified:true,externalBackupConfirmed:true}});
    local.entries[0].notes='first';const stage=t.stage.bind(t);let fail=true;
    t.stage=async o=>{await stage(o);if(fail){fail=false;throw Error('offline');}};
    await expect(runIncrementalSync(identity,t,p)).rejects.toThrow('offline');
    local.entries[0].notes='second';
    await runIncrementalSync(identity,t,p);
    expect((await p.read())?.state.recovery?.length).toBe(1);
    expect((await restoreIncremental(identity,(await t.head())!.root,r=>t.fetch(r))).vault.entries[0].notes).toBe('second');
  });
});

describe('causal three-way merge',()=>{
  it('merges fields without clocks, preserves competing password groups',()=>{
    const b={id:'x',password:'old',passwordHistory:[],notes:'old',updatedAt:100};
    const l={...b,password:'left',passwordHistory:[{value:'old'}],updatedAt:1};
    const r={...b,notes:'right',updatedAt:999};
    expect(mergeRecord(b,l,r).value).toMatchObject({password:'left',notes:'right'});
    const conflict=mergeRecord(b,l,{...r,password:'right'});
    expect(conflict.conflicts.map(c=>c.group)).toEqual(['password']);
    expect(mergeRecord(b,null,r).conflicts[0].group).toBe('record');
  });
  it('does not silently discard edit versus delete',()=>{
    const entry=blankEntry(),base={...newVault(),entries:[entry]};
    const result=reconcileVault(base,newVault(),{...base,entries:[{...entry,notes:'changed'}]});
    expect(result.conflicts[0].kind).toBe('entry');
  });
});
