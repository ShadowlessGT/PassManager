import type {VaultData} from './types';

const valid=(id:unknown):id is string=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
export type IdFindings={invalidEntries:number;invalidCategories:number;duplicateIds:number;ambiguousParents:number;missingParents:number};
export function inspectSyncIds(vault:VaultData):IdFindings {
  const result:IdFindings={invalidEntries:0,invalidCategories:0,duplicateIds:0,ambiguousParents:0,missingParents:0};
  const seen=new Set<string>(),categories=new Map<string,number>();
  for(const c of vault.categories??[])categories.set(c.id,(categories.get(c.id)??0)+1);
  for(const [kind,items] of [['entry',vault.entries],['category',vault.categories??[]]] as const)for(const item of items){
    if(!valid(item.id)){if(kind==='entry')result.invalidEntries++;else result.invalidCategories++;}
    if(seen.has(item.id))result.duplicateIds++;seen.add(item.id);
  }
  for(const c of vault.categories??[])if(c.parentId!==undefined && c.parentId!==null){
    const count=categories.get(c.parentId)??0;
    if(count>1)result.ambiguousParents++;else if(!count)result.missingParents++;
  }
  return result;
}
export const needsSyncIdRepair=(v:VaultData)=>Object.values(inspectSyncIds(v)).some(Boolean);

/** Only repairs IDs used as cloud object paths. Other IDs and all payloads remain unchanged.
 * Ambiguous parent references cannot be inferred safely and require manual resolution. */
export async function repairSyncIds(vault:VaultData):Promise<VaultData> {
  const findings=inspectSyncIds(vault);
  if(findings.ambiguousParents || findings.missingParents)throw Error('SYNC_ID_REFERENCE_AMBIGUOUS');
  const reserved=new Set([...vault.entries,...(vault.categories??[])].map(x=>x.id).filter(valid));
  const used=new Set<string>();
  const allocate=async(id:string,kind:string,index:number)=>{
    if(valid(id) && !used.has(id)){used.add(id);return id;}
    for(let attempt=0;;attempt++){
      const input=new TextEncoder().encode(JSON.stringify(['parola-p028-id-v1',kind,index,id,attempt]));
      const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',input));
      const candidate='p28-'+Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
      if(!reserved.has(candidate) && !used.has(candidate)){used.add(candidate);return candidate;}
    }
  };
  const entries=[] as VaultData['entries'];
  for(let n=0;n<vault.entries.length;n++){const e=vault.entries[n];entries.push({...e,id:await allocate(e.id,'entry',n)});}
  const categories=[] as NonNullable<VaultData['categories']>,mapping=new Map<string,string>();
  for(let n=0;n<(vault.categories??[]).length;n++){
    const c=vault.categories![n],id=await allocate(c.id,'category',n);
    mapping.set(c.id,id);categories.push({...c,id});
  }
  for(const c of categories)if(c.parentId!==undefined && c.parentId!==null)c.parentId=mapping.get(c.parentId)!;
  const repaired={...vault,entries,...(vault.categories?{categories}:{})};
  if(needsSyncIdRepair(repaired))throw Error('SYNC_ID_REFERENCE_AMBIGUOUS');
  return repaired;
}
