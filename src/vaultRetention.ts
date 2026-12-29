import {decryptVault,type EncryptedEnvelope} from './crypto';
import {listStoredGenerations,readStoredGeneration,listRecoveryCopies,readRecoveryCopy,readLocalVault,pruneStoredGenerations} from './storage';
import {listReplicas,readReplica,pruneReplicas,replicaAvailable} from './vaultReplica';

export type RetentionItem={id:string; time:number; verified:boolean; fingerprint?:string};
/** Unknown, future-dated and unauthenticated copies are always retained. */
export function retentionPlan(items:RetentionItem[],now:number):{remove:string[];protectedIds:string[]} {
  const sorted=[...items].sort((a,b)=>b.time-a.time || a.id.localeCompare(b.id));
  const keep=new Set<string>();
  for(const item of sorted)if(!item.verified || !Number.isFinite(item.time) || item.time<=0 || item.time>now)keep.add(item.id);
  const valid=sorted.filter(x=>x.verified && Number.isFinite(x.time) && x.time>0 && x.time<=now);
  for(const item of valid.slice(0,20))keep.add(item.id);
  const buckets=new Set<string>();
  for(const item of valid) {
    const age=now-item.time;
    const day=Math.floor(item.time/86400000);
    const date=new Date(item.time);
    const periods:string[]=[];
    if(age<30*86400000)periods.push('d:'+day);
    if(age<84*86400000)periods.push('w:'+Math.floor((day+3)/7));
    if(age<366*86400000)periods.push('m:'+date.getUTCFullYear()+'-'+date.getUTCMonth());
    for(const period of periods)if(!buckets.has(period)){buckets.add(period);keep.add(item.id);}
  }
  const distinct=new Set<string>(),protectedIds:string[]=[];
  for(const item of valid) {
    const fingerprint=item.fingerprint??item.id;
    if(!distinct.has(fingerprint)){distinct.add(fingerprint);protectedIds.push(item.id);}
    if(protectedIds.length===2)break;
  }
  return {remove:protectedIds.length<2?[]:valid.filter(x=>!keep.has(x.id)).map(x=>x.id),protectedIds};
}

let running=false;
const LAST='parola.local-retention-v1';
/** Maintenance is best-effort. It never removes copies that cannot be authenticated. */
export async function maintainLocalRetention(key:CryptoKey,salt:string):Promise<void> {
  if(running)return;
  try {const last=Number(localStorage.getItem(LAST)||0);if(Date.now()-last<86400000)return;}catch{return;}
  running=true;
  try {
    const verify=async(id:string,read:()=>Promise<EncryptedEnvelope|null>,time:(e:EncryptedEnvelope)=>number):Promise<RetentionItem>=>{
      try {
        const env=await read();
        if(!env || env.salt!==salt)return {id,time:0,verified:false};
        const clear=await decryptVault(env,key);
        return {id,time:time(env),fingerprint:env.nonce,verified:Array.isArray(clear.entries)&&clear.entries.length>0};
      } catch {return {id,time:0,verified:false};}
    };
    const localIds=await listStoredGenerations();
    const recoveryIds=await listRecoveryCopies();
    const nativeIds=replicaAvailable()?await listReplicas():[];
    // Avoid expensive decryptions when neither store exceeds the minimum retained set.
    if(localIds.length+recoveryIds.length<=20 && nativeIds.length<=20) return;
    const local:RetentionItem[]=[],native:RetentionItem[]=[];
    for(const id of localIds)local.push(await verify(id,()=>readStoredGeneration(id),e=>e.updatedAt));
    for(const id of recoveryIds)local.push(await verify(id,()=>readRecoveryCopy(id),e=>e.updatedAt));
    for(const id of nativeIds)native.push(await verify(id,()=>readReplica(id),e=>e.updatedAt));
    if((await readLocalVault())?.salt!==salt)return;
    const a=retentionPlan(local,Date.now()),b=retentionPlan(native,Date.now());
    if(a.protectedIds.length>=2 && a.remove.length)await pruneStoredGenerations(a.remove,a.protectedIds,salt);
    if(b.protectedIds.length>=2 && b.remove.length)await pruneReplicas(b.remove,b.protectedIds,salt);
    localStorage.setItem(LAST,String(Date.now()));
  } finally {running=false;}
}
