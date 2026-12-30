import {mergeRecord,type MergeConflict} from './incrementalMerge';
import type {VaultData} from './types';

export type VaultConflict={kind:'entry'|'category'|'settings';id:string;details:MergeConflict[]};
/** Merge only against a known, authenticated common base. Never use device clocks. */
export function reconcileVault(base:VaultData,local:VaultData,remote:VaultData):{vault:VaultData;conflicts:VaultConflict[]} {
  const conflicts:VaultConflict[]=[];
  function mergeList<T extends {id:string}>(kind:'entry'|'category',b:T[],l:T[],r:T[]):T[] {
    const bm=new Map(b.map(x=>[x.id,x])),lm=new Map(l.map(x=>[x.id,x])),rm=new Map(r.map(x=>[x.id,x]));
    const ids=new Set([...l.map(x=>x.id),...r.map(x=>x.id),...b.map(x=>x.id)]),result:T[]=[];
    for(const id of ids) {
      const m=mergeRecord(bm.get(id)??null,lm.get(id)??null,rm.get(id)??null);
      if(m.conflicts.length)conflicts.push({kind,id,details:m.conflicts});
      if(m.value)result.push(m.value);
    }
    return result;
  }
  const entries=mergeList('entry',base.entries,local.entries,remote.entries);
  const categories=mergeList('category',base.categories??[],local.categories??[],remote.categories??[]);
  const settings=(v:VaultData)=>({backupSettings:v.backupSettings,backupWithoutImages:v.backupWithoutImages});
  const s=mergeRecord(settings(base),settings(local),settings(remote));
  if(s.conflicts.length)conflicts.push({kind:'settings',id:'root',details:s.conflicts});
  const vault:VaultData={version:1,entries,...(base.categories||local.categories||remote.categories?{categories}:{}),
    ...(s.value?.backupSettings?{backupSettings:s.value.backupSettings}:{}),...(s.value?.backupWithoutImages?{backupWithoutImages:true}:{})};
  return {vault,conflicts};
}

/** Apply explicit decisions to a preview. The caller must recheck the head and local revision. */
export function resolveVaultConflicts(preview:VaultData,conflicts:VaultConflict[],choices:Record<string,'local'|'remote'>):VaultData {
  const result=structuredClone(preview);
  for(const conflict of conflicts)for(const detail of conflict.details) {
    const choice=choices[`${conflict.kind}:${conflict.id}:${detail.group}`];
    if(choice!=='local' && choice!=='remote')throw new Error('SYNC_DECISION_REQUIRED');
    const selected=detail[choice];
    if(conflict.kind==='settings') {
      if(!selected || typeof selected!=='object' || !['backupSettings','backupWithoutImages'].includes(detail.group))throw new Error('SYNC_DECISION_INVALID');
      delete (result as unknown as Record<string,unknown>)[detail.group];Object.assign(result,selected);
      continue;
    }
    const list=(conflict.kind==='entry'?result.entries:(result.categories??=[])) as {id:string}[];
    const index=list.findIndex(x=>x.id===conflict.id);
    if(detail.group==='record') {
      if(index>=0)list.splice(index,1);
      if(selected!==null && selected!==undefined)list.push(selected as {id:string});
    } else {
      if(index<0 || !selected || typeof selected!=='object')throw new Error('SYNC_DECISION_INVALID');
      const target=list[index] as unknown as Record<string,unknown>;
      const fields=detail.group==='password'?['password','passwordChangedAt','passwordHistory','keepPasswordHistory']:[detail.group];
      for(const field of fields)delete target[field];
      Object.assign(target,selected);
    }
  }
  return result;
}
