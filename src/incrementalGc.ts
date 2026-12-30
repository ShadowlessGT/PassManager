import {collection,getDocsFromServer,type Firestore} from 'firebase/firestore';
import {httpsCallable,type Functions} from 'firebase/functions';
import {deriveReadKeys,openSyncObject,type SealedObject} from './incrementalCrypto';
import {restoreIncremental,type ObjectRef,type SyncIdentity} from './incrementalVault';
import type {IncrementalTransport} from './incrementalTransport';
import type {DurableState} from './incrementalSync';

/** Mark every authenticated committed snapshot, its ancestors and local recovery plans.
 * Any missing key, malformed commit, failed read or failed decryption aborts collection. */
export async function markIncrementalHistory(identity:SyncIdentity,roots:ObjectRef[],transport:IncrementalTransport,
  local:DurableState|null):Promise<Set<string>> {
  const marked=new Set<string>(),visited=new Set<string>();
  const keys=new Map<SealedObject['context']['kind'],CryptoKey[]>();
  const visit=async(o:SealedObject)=>{
    const c=o.context;
    if(c.uid!==identity.uid || c.vaultId!==identity.vaultId)throw Error('GC_CONTEXT');
    if(visited.has(c.revision))return;
    let readKeys=keys.get(c.kind);if(!readKeys){readKeys=await deriveReadKeys(identity,c.kind);keys.set(c.kind,readKeys);}
    await openSyncObject(o,readKeys,c);visited.add(c.revision);marked.add(c.revision);
    for(const parent of c.parents){const p=await transport.fetchRevision(parent);
      if(p.context.kind!==c.kind || p.context.objectId!==c.objectId || p.context.revision!==parent)throw Error('GC_PARENT');
      await visit(p);
    }
  };
  for(const root of roots)await restoreIncremental(identity,root,async r=>{
    const o=await transport.fetch(r);await visit(o);return o;
  });
  for(const plan of [local?.pending,...(local?.recovery??[]).map(r=>r.plan)])if(plan){
    marked.add(plan.snapshot.root.revision);
    for(const o of plan.objects)marked.add(o.context.revision);
  }
  return marked;
}

/** Run only with an authenticated, server-held lease. No partial mark may delete. */
export async function collectIncrementalOrphans(identity:SyncIdentity,transport:IncrementalTransport,db:Firestore,functions:Functions,
  currentUid:()=>string|null,readState:()=>Promise<DurableState|null>):Promise<number> {
  const call=httpsCallable<Record<string,unknown>,Record<string,unknown>>(functions,'incrementalGarbageCollection');
  const guard=()=>{if(currentUid()!==identity.uid)throw Error('ACCOUNT_CHANGED');};
  guard();const lease=(await call({action:'begin'})).data;
  if(typeof lease.token!=='string' || typeof lease.root!=='string' || !Number.isSafeInteger(lease.sequence))throw Error('GC_LEASE');
  const token=lease.token;
  try {
    let after:string|null=null;const candidates:string[]=[];
    for(let page=0;;page++) {
      guard();if(page>=1000)throw Error('GC_SCAN_LIMIT');
      const result=(await call({action:'scan',token,after})).data;
      if(!Array.isArray(result.ids) || !result.ids.every(x=>typeof x==='string') || !(result.next===null || typeof result.next==='string'))throw Error('GC_SCAN');
      candidates.push(...result.ids);after=result.next as string|null;if(!after)break;
    }
    if(!candidates.length)return 0;
    guard();const commits=await getDocsFromServer(collection(db,'vaults',identity.uid,'incrementalCommits'));
    const ordered=commits.docs.map(d=>d.data() as {root:ObjectRef;sequence:number}).sort((a,b)=>a.sequence-b.sequence);
    if(ordered.length!==lease.sequence || ordered.some((c,n)=>c.sequence!==n+1 || c.root.kind!=='manifest' || c.root.objectId!=='root' ||
      (n===0?c.root.parents.length!==0:!c.root.parents.includes(ordered[n-1].root.revision))) || ordered.at(-1)?.root.revision!==lease.root)throw Error('GC_HISTORY');
    const marked=await markIncrementalHistory(identity,ordered.map(c=>c.root),transport,await readState());
    const orphan=[...new Set(candidates)].filter(id=>!marked.has(id));let deleted=0;
    for(let n=0;n<orphan.length;n+=25){guard();const result=(await call({action:'delete',token,ids:orphan.slice(n,n+25)})).data;
      if(typeof result.deleted!=='number')throw Error('GC_CONFIRMATION');deleted+=result.deleted;}
    return deleted;
  } finally {try{await call({action:'end',token});}catch{/* Lease expires server-side. */}}
}
