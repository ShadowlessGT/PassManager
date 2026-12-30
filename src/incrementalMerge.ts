/** Three-way merge against an authenticated common ancestor. Wall clocks never decide causality. */
export type MergeRecord = Record<string, unknown>;
export type MergeConflict = {group:string; base:unknown; local:unknown; remote:unknown};
export type MergeResult<T> = {value:T|null; conflicts:MergeConflict[]};

function canonical(value:unknown):string {
  if(value===undefined)return 'undefined';
  if(value===null || typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  return '{'+Object.keys(value).filter(k=>(value as MergeRecord)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical((value as MergeRecord)[k])).join(',')+'}';
}
export const sameValue=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const passwordGroup=['password','passwordChangedAt','passwordHistory','keepPasswordHistory'];

/** null denotes a tombstone. Conflicting results require an explicit user decision. */
export function mergeRecord<T extends object>(base:T|null,local:T|null,remote:T|null):MergeResult<T> {
  if(sameValue(local,remote))return {value:local,conflicts:[]};
  if(sameValue(local,base))return {value:remote,conflicts:[]};
  if(sameValue(remote,base))return {value:local,conflicts:[]};
  if(!base || !local || !remote)return {value:local,conflicts:[{group:'record',base,local,remote}]};
  const b=base as MergeRecord,l=local as MergeRecord,r=remote as MergeRecord;
  if('id' in b && (b.id!==l.id || b.id!==r.id))throw new Error('SYNC_ID_MISMATCH');
  const output:MergeRecord={},conflicts:MergeConflict[]=[];
  const keys=new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)]);
  const groups:string[][]=[];
  if(passwordGroup.some(k=>keys.has(k)))groups.push(passwordGroup);
  for(const k of keys)if(!passwordGroup.includes(k) && k!=='updatedAt')groups.push([k]);
  const project=(obj:MergeRecord,group:string[])=>Object.fromEntries(group.filter(k=>k in obj).map(k=>[k,obj[k]]));
  for(const group of groups) {
    const bv=project(b,group),lv=project(l,group),rv=project(r,group);
    let chosen=lv;
    if(sameValue(lv,bv))chosen=rv;
    else if(!sameValue(rv,bv) && !sameValue(lv,rv))conflicts.push({group:group[0],base:bv,local:lv,remote:rv});
    Object.assign(output,chosen);
  }
  // Informational only. It never determines the winning value.
  if('updatedAt' in b || 'updatedAt' in l || 'updatedAt' in r)output.updatedAt=l.updatedAt ?? r.updatedAt ?? b.updatedAt;
  return {value:output as T,conflicts};
}
