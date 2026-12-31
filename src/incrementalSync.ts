import {deriveObjectKey,deriveReadKeys,openSyncObject,sealObject,type ObjectContext,type SealedObject} from './incrementalCrypto';
import {planIncremental,restoreIncremental,type SyncIdentity,type SyncSnapshot,type SyncPlan} from './incrementalVault';
import {reconcileVault,resolveVaultConflicts,type VaultConflict} from './incrementalReconcile';
import {sameValue} from './incrementalMerge';
import type {IncrementalTransport} from './incrementalTransport';
import type {VaultData} from './types';
import {readIncrementalState,writeIncrementalState} from './storage';
import {syncWorkers} from './syncWork';

export type DurableState={base:SyncSnapshot|null;sequence:number;pending:SyncPlan|null;expected:string|null;baseline:string|null;before:VaultData|null;after?:VaultData;
  recovery?:{plan:SyncPlan;before:VaultData|null;after?:VaultData}[]};
function stateContext(i:SyncIdentity,revision:string,parents:string[]):ObjectContext {
  return {uid:i.uid,vaultId:i.vaultId,kind:'manifest',objectId:'local-state',revision,parents};
}
export async function loadSyncState(i:SyncIdentity):Promise<{state:DurableState;revision:string;oldKey?:boolean}|null> {
  const sealed=await readIncrementalState(i.uid,i.vaultId);if(!sealed)return null;
  const keys=await deriveReadKeys(i,'manifest');
  const c=sealed.context;
  for(let n=0;n<keys.length;n++)try{
    const state=await openSyncObject<DurableState>(sealed,[keys[n]],stateContext(i,c.revision,c.parents));
    return {state,revision:c.revision,oldKey:n>0};
  }catch{/* Try a retained historical key. */}
  throw Error('SYNC_STATE_KEY_REQUIRED');
}
export async function saveSyncState(i:SyncIdentity,state:DurableState,expected:string|null):Promise<string> {
  const revision=crypto.randomUUID(),key=await deriveObjectKey(i.master,i.uid,i.vaultId,'manifest');
  const sealed=await sealObject(state,key,stateContext(i,revision,expected?[expected]:[]));
  await writeIncrementalState(i.uid,i.vaultId,sealed,expected);return revision;
}

/** Stage an already durable plan. Replays reuse its exact ciphertext and revisions.
 * The caller must durably save the verified local vault before acknowledging this state. */
export async function sendSyncPlan(transport:IncrementalTransport,plan:SyncPlan,expected:string|null,baseline:string|null,identity?:SyncIdentity):Promise<number> {
  const entries=new Set<string>(),attachments=new Set<string>();
  let chars=0;
  for(const o of plan.objects){if(o.context.kind==='entry')entries.add(o.context.objectId);
    if(o.context.kind==='attachment')attachments.add(o.context.objectId);chars+=o.ciphertext.length;}
  const report=(phase:Parameters<NonNullable<IncrementalTransport['report']>>[0]['phase'],done:number)=>
    transport.report?.({phase,done,total:plan.objects.length,entries:entries.size,attachments:attachments.size,ciphertextChars:chars});
  report('upload',0);
  let done=0;
  const verified=new Map<string,SealedObject>();
  await syncWorkers(plan.objects,async object=>{
    const {kind,objectId,revision,parents}=object.context;
    let checked:SealedObject;
    if(transport.stageVerified)checked=await transport.stageVerified(object);
    else {await transport.stage(object);checked=await transport.fetch({kind,objectId,revision,parents});}
    if(!sameValue(checked,object))throw new Error('SYNC_CONFIRMATION_FAILED');
    // Keep the original only after an exact authenticated server comparison.
    verified.set(revision,object);report('upload',++done);
  });
  report('verify',done);
  if(expected===null && identity) {
    const restored=await restoreIncremental(identity,plan.snapshot.root,r=>{
      const cached=verified.get(r.revision);
      if(cached && sameValue({kind:cached.context.kind,objectId:cached.context.objectId,
        revision:cached.context.revision,parents:cached.context.parents},r))return Promise.resolve(cached);
      return transport.fetch(r);
    });
    if(!sameValue(restored.vault,plan.snapshot.vault))throw new Error('SYNC_MIGRATION_VERIFY_FAILED');
  }
  report('activate',done);
  const sequence=await transport.activate(plan.snapshot.root,expected,baseline);
  report('confirmed',done);
  return sequence;
}

/** Calculate the next step without mutating local or remote state. Conflicts never auto-upload. */
export async function prepareSync(i:SyncIdentity,transport:IncrementalTransport,base:SyncSnapshot|null,local:VaultData,
  removals:{entries?:string[];categories?:string[]}={}):Promise<
    {status:'conflict';conflicts:VaultConflict[];preview:VaultData;remote:SyncSnapshot;sequence:number} |
    {status:'ready';local:VaultData;plan:SyncPlan;expected:string|null;sequence:number;remote?:SyncSnapshot} |
    {status:'unchanged';local:VaultData;base:SyncSnapshot;sequence:number}> {
  const head=await transport.head();
  if(!head) {
    if(base)throw new Error('SYNC_HEAD_ROLLBACK');
    return {status:'ready',local,plan:await planIncremental(i,local),expected:null,sequence:0};
  }
  if(!base)throw new Error('SYNC_BASE_REQUIRED');
  let remote=base;
  if(head.root.revision!==base.root.revision) {
    // Walk authenticated root parents to reject rollback and divergent histories.
    let cursor=head.root;const seen=new Set<string>();
    const keys=await deriveReadKeys(i,'manifest');
    while(cursor.revision!==base.root.revision) {
      if(seen.has(cursor.revision) || seen.size>=256 || cursor.kind!=='manifest' || cursor.objectId!=='root')throw new Error('SYNC_HEAD_ROLLBACK');
      seen.add(cursor.revision);
      await openSyncObject(await transport.fetch(cursor),keys,{uid:i.uid,vaultId:i.vaultId,...cursor});
      const parent=cursor.parents[0];if(!parent)throw new Error('SYNC_HEAD_ROLLBACK');
      if(parent===base.root.revision)break;
      // Fetching by revision requires the authenticated parent context from the stored object.
      const parentObject=await transport.fetchRevision(parent);
      const c=parentObject.context;
      cursor={kind:c.kind,objectId:c.objectId,revision:c.revision,parents:c.parents};
    }
    remote=await restoreIncremental(i,head.root,r=>transport.fetch(r),base);
  }
  const merged=reconcileVault(base.vault,local,remote.vault);
  if(merged.conflicts.length)return {status:'conflict',conflicts:merged.conflicts,preview:merged.vault,remote,sequence:head.sequence};
  if(sameValue(merged.vault,remote.vault))return {status:'unchanged',local:merged.vault,base:remote,sequence:head.sequence};
  // Only explicit local deletions may remove remote objects.
  return {status:'ready',local:merged.vault,plan:await planIncremental(i,merged.vault,remote,removals),expected:head.root.revision,sequence:head.sequence,remote};
}

export interface SyncPersistence {
  read():Promise<{state:DurableState;revision:string;oldKey?:boolean}|null>;
  write(state:DurableState,expected:string|null):Promise<string>;
  local():Promise<VaultData>;
  /** Must compare the expected vault and durably save the replacement, keeping recovery generations. */
  replaceLocal(expected:VaultData,next:VaultData):Promise<void>;
}

/** Resume a durable outbox before planning new work. No plaintext keys are persisted.
 * The caller must explicitly authorize initial migration and supply the verified backup token. */
export async function runIncrementalSync(i:SyncIdentity,t:IncrementalTransport,p:SyncPersistence,
  options:{initial?:{baseline:string|null;verified:true;externalBackupConfirmed:true};removals?:{entries?:string[];categories?:string[]}}={}):Promise<
    {status:'synced';sequence:number}|{status:'conflict';conflicts:VaultConflict[];preview:VaultData;local:VaultData;head:string}> {
  let stored=await p.read();
  if(!stored) {
    if(!options.initial?.verified || !options.initial.externalBackupConfirmed)throw new Error('SYNC_MIGRATION_CONSENT_REQUIRED');
    if(await t.head())throw new Error('SYNC_BASE_REQUIRED');
    const local=await p.local();
    const plan=await planIncremental(i,local);
    const state:DurableState={base:null,sequence:0,pending:plan,expected:null,baseline:options.initial.baseline,before:local};
    stored={state,revision:await p.write(state,null)};
  }
  if(stored.oldKey) {
    const state=stored.state,head=await t.head();
    if(state.pending && head?.root.revision!==state.pending.snapshot.root.revision && (head?.root.revision??null)===state.expected) {
      if((state.recovery?.length??0)>=8)throw Error('SYNC_RECOVERY_LIMIT');
      // Never upload ciphertext encrypted with a retired data key. Keep the old
      // plan locally and rebuild against the exact expected committed snapshot.
      const prior=head?await restoreIncremental(i,head.root,r=>t.fetch(r)):undefined;
      const target=state.pending.snapshot.vault;
      const removals={entries:prior?.vault.entries.filter(e=>!target.entries.some(t=>t.id===e.id)).map(e=>e.id),
        categories:prior?.vault.categories?.filter(c=>!target.categories?.some(t=>t.id===c.id)).map(c=>c.id)};
      const pending=await planIncremental(i,target,prior,removals);
      const next={...state,pending,recovery:[...(state.recovery??[]),{plan:state.pending,before:state.before,after:state.after}]};
      stored={state:next,revision:await p.write(next,stored.revision)};
    } else if(!state.pending)stored={state,revision:await p.write(state,stored.revision)};
  }
  const resume=async(state:DurableState,revision:string):Promise<{status:'synced';sequence:number}>=>{
    const plan=state.pending!;
    const head=await t.head();
    let sequence:number;
    if(head?.root.revision===plan.snapshot.root.revision)sequence=head.sequence;
    else {
      const current=await p.local(),after=state.after??plan.snapshot.vault;
      const remoteMoved=(head?.root.revision??null)!==state.expected;
      const localMoved=!sameValue(current,after) && (!state.before || !sameValue(current,state.before));
      if(remoteMoved || localMoved) {
        if(!state.base && head)throw new Error('SYNC_BASE_REQUIRED');
        if((state.recovery?.length??0)>=8)throw new Error('SYNC_RECOVERY_LIMIT');
        // Keep the entire interrupted plan encrypted before replanning from the durable local vault.
        const saved={...state,recovery:[...(state.recovery??[]),{plan,before:state.before,after:state.after}],pending:null,after:undefined};
        if(!state.base) {
          const replacement=await planIncremental(i,current);
          const next={...saved,pending:replacement,before:current};
          const rev=await p.write(next,revision);return resume(next,rev);
        }
        await p.write({...saved,before:null,expected:null,baseline:null},revision);
        const result=await runIncrementalSync(i,t,p);
        if(result.status!=='synced')throw new Error('SYNC_CONFLICT_REQUIRED');
        return result;
      }
      if(!sameValue(current,after)) {
        await p.replaceLocal(current,after);
      }
      sequence=await sendSyncPlan(t,plan,state.expected,state.baseline,i);
    }
    const confirmed=await t.head();
    if(!confirmed || confirmed.root.revision!==plan.snapshot.root.revision || confirmed.sequence!==sequence)throw new Error('SYNC_CONFIRMATION_FAILED');
    const next:DurableState={...state,base:plan.snapshot,sequence,pending:null,expected:null,baseline:null,before:null,after:undefined};
    await p.write(next,revision);
    return {status:'synced',sequence};
  };
  if(stored.state.pending)return resume(stored.state,stored.revision);
  if(!stored.state.base)throw new Error('SYNC_BASE_REQUIRED');
  const local=await p.local();
  const prepared=await prepareSync(i,t,stored.state.base,local,options.removals);
  if(prepared.status==='conflict')return {status:'conflict',conflicts:prepared.conflicts,preview:prepared.preview,local,head:prepared.remote.root.revision};
  if(prepared.status==='unchanged') {
    if(!sameValue(local,prepared.local))await p.replaceLocal(local,prepared.local);
    if(prepared.base.root.revision!==stored.state.base.root.revision)
      await p.write({...stored.state,base:prepared.base,sequence:prepared.sequence,pending:null,expected:null,baseline:null,before:null,after:undefined},stored.revision);
    return {status:'synced',sequence:prepared.sequence};
  }
  const state:DurableState={...stored.state,pending:prepared.plan,expected:prepared.expected,baseline:null,before:local};
  const revision=await p.write(state,stored.revision);
  return resume(state,revision);
}

/** Explicitly upload one entry and its category dependencies. Other local edits remain pending. */
export async function syncSingleEntry(i:SyncIdentity,t:IncrementalTransport,p:SyncPersistence,id:string,
  removals:{entries?:string[];categories?:string[]}={}):Promise<{status:'synced';sequence:number}> {
  let stored=await p.read();
  if(!stored?.state.base || stored.state.pending)throw new Error('SYNC_PENDING_REQUIRED');
  if(stored.oldKey)stored={state:stored.state,revision:await p.write(stored.state,stored.revision)};
  const local=await p.local(),prepared=await prepareSync(i,t,stored.state.base,local,removals);
  if(prepared.status==='conflict')throw new Error('SYNC_CONFLICT_REQUIRED');
  const remote=prepared.status==='unchanged'?prepared.base:prepared.remote;
  if(!remote)throw new Error('SYNC_BASE_REQUIRED');
  const merged=prepared.local,entry=merged.entries.find(e=>e.id===id);
  if(!entry)throw new Error('SYNC_ENTRY_MISSING');
  const scoped=structuredClone(remote.vault);
  const index=scoped.entries.findIndex(e=>e.id===id);
  if(index<0)scoped.entries.push(entry);else scoped.entries[index]=entry;
  const normalize=(s:string)=>s.trim().toLocaleLowerCase('de');
  const names=new Set(entry.categories.map(normalize));
  const required=new Set<string>();
  const categories=merged.categories??[];
  for(const c of categories)if(names.has(normalize(c.name)))required.add(c.id);
  for(const categoryId of required) {
    const c=categories.find(x=>x.id===categoryId);
    if(c?.parentId)required.add(c.parentId);
  }
  if(required.size) {
    scoped.categories??=[];
    for(const c of categories.filter(x=>required.has(x.id))) {
      const n=scoped.categories.findIndex(x=>x.id===c.id);
      if(n>=0 && scoped.categories[n].name!==c.name && scoped.entries.some(e=>e.id!==id &&
        e.categories.some(name=>normalize(name)===normalize(scoped.categories![n].name))))throw new Error('SYNC_CATEGORY_RENAME_REQUIRES_FULL_SYNC');
      if(n<0)scoped.categories.push(c);else scoped.categories[n]=c;
    }
  }
  if(sameValue(scoped,remote.vault)) {
    if(!sameValue(local,merged))await p.replaceLocal(local,merged);
    await p.write({...stored.state,base:remote,sequence:prepared.sequence,pending:null,expected:null,baseline:null,before:null,after:undefined},stored.revision);
    return {status:'synced',sequence:prepared.sequence};
  }
  const plan=await planIncremental(i,scoped,remote);
  const state:DurableState={...stored.state,pending:plan,expected:remote.root.revision,baseline:null,before:local,after:merged};
  await p.write(state,stored.revision);
  const result=await runIncrementalSync(i,t,p);
  if(result.status!=='synced')throw new Error('SYNC_CONFLICT_REQUIRED');
  return result;
}

/** Resolve only the exact local and remote versions shown to the user. */
export async function resolveIncrementalSync(i:SyncIdentity,t:IncrementalTransport,p:SyncPersistence,
  shownLocal:VaultData,shownHead:string,choices:Record<string,'local'|'remote'>,
  removals:{entries?:string[];categories?:string[]}={}):Promise<{status:'synced';sequence:number}|{status:'conflict';conflicts:VaultConflict[];preview:VaultData;local:VaultData;head:string}> {
  const stored=await p.read(),local=await p.local();
  if(!stored?.state.base || stored.state.pending || !sameValue(local,shownLocal))throw new Error('SYNC_LOCAL_CHANGED');
  const prepared=await prepareSync(i,t,stored.state.base,local,removals);
  if(prepared.status!=='conflict' || prepared.remote.root.revision!==shownHead)throw new Error('SYNC_REMOTE_CHANGED');
  const resolved=resolveVaultConflicts(prepared.preview,prepared.conflicts,choices);
  const approved={entries:[...(removals.entries??[])],categories:[...(removals.categories??[])]};
  for(const c of prepared.conflicts)if(c.kind!=='settings' && c.details.some(d=>d.group==='record') &&
    !((c.kind==='entry'?resolved.entries:resolved.categories??[]).some(x=>x.id===c.id))) {
    (c.kind==='entry'?approved.entries:approved.categories).push(c.id);
  }
  const plan=await planIncremental(i,resolved,prepared.remote,approved);
  const state:DurableState={...stored.state,pending:plan,expected:shownHead,baseline:null,before:local};
  await p.write(state,stored.revision);
  return runIncrementalSync(i,t,p);
}
