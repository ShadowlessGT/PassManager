import {describe,it,expect} from 'vitest';
import {blankEntry,newVault} from './types';
import {inspectSyncIds,repairSyncIds,needsSyncIdRepair} from './syncIdRepair';

describe('P0.28 cloud ID repair',()=>{
  it('preserves payloads, order, history, images and category parents deterministically',async()=>{
    const a={...blankEntry(),id:'duplicate',categories:['Folder'],images:['data:image/png;base64,AAAA'],
      passwordHistory:[{value:'synthetic',replacedAt:42}]};
    const vault={...newVault(),entries:[a,{...a,id:'duplicate',title:'second'},{...a,id:'bad/id'}],
      categories:[{id:'bad parent',name:'Folder',icon:'folder',color:'#123456'},
        {id:'child',parentId:'bad parent',name:'Child',icon:'folder',color:'#123456'}]};
    const before=structuredClone(vault);
    expect(inspectSyncIds(vault)).toMatchObject({invalidEntries:1,invalidCategories:1,duplicateIds:1});
    const fixed=await repairSyncIds(vault);
    expect(vault).toEqual(before);
    expect(needsSyncIdRepair(fixed)).toBe(false);
    expect(fixed.entries.map(({id:_,...e})=>e)).toEqual(vault.entries.map(({id:_,...e})=>e));
    expect(fixed.categories![1].parentId).toBe(fixed.categories![0].id);
    expect(await repairSyncIds(vault)).toEqual(fixed);
    expect(await repairSyncIds(fixed)).toEqual(fixed);
  });
  it('refuses ambiguous or missing parent references without changing input',async()=>{
    const c={id:'dup',name:'Folder',icon:'folder',color:'#123456'};
    const v={...newVault(),categories:[c,{...c,name:'Other'},{...c,id:'child',parentId:'dup'}]};
    await expect(repairSyncIds(v)).rejects.toThrow('SYNC_ID_REFERENCE_AMBIGUOUS');
    await expect(repairSyncIds({...v,categories:[{...c,parentId:'missing'}]})).rejects.toThrow();
  });
});
