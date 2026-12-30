import {describe,expect,it} from 'vitest';
import {blankEntry,newVault} from './types';
import {projectSyncImages,mergeSyncImages,DEFAULT_IMAGE_SYNC,imageForSync} from './imageSync';

const vault=()=>({...newVault(),entries:[{...blankEntry(),id:'entry',images:['original']}]});
describe('account image synchronization',()=>{
  it('defaults off and does not upload new originals',async()=>{
    const local=vault(),before=structuredClone(local);
    expect((await projectSyncImages(local,null,DEFAULT_IMAGE_SYNC)).entries[0].images).toEqual([]);
    expect(local).toEqual(before);
  });
  it('retains previously synchronized images while disabled',async()=>{
    const local=vault(),base=vault();base.entries[0].images=['remote'];
    const projected=await projectSyncImages(local,base,DEFAULT_IMAGE_SYNC);
    expect(projected.entries[0].images).toEqual(['remote']);
    expect((await mergeSyncImages(local,projected,base,DEFAULT_IMAGE_SYNC)).entries[0].images).toEqual(['original']);
    local.entries[0].images=[];
    expect((await projectSyncImages(local,base,{enabled:true,quality:'original'})).entries[0].images).toEqual(['remote']);
  });
  it('maps derivatives back to original data and rejects loss of local originals',async()=>{
    const local=vault(),policy={enabled:true,quality:'high'} as const;
    const projected=await projectSyncImages(local,null,policy,async()=> 'derivative');
    expect((await mergeSyncImages(local,projected,projected,policy)).entries[0].images).toEqual(['original']);
    const removed=structuredClone(projected);removed.entries[0].images=[];
    await expect(mergeSyncImages(local,projected,removed,policy)).rejects.toThrow('SYNC_IMAGE_CONFLICT');
    await expect(mergeSyncImages(local,projected,newVault(),DEFAULT_IMAGE_SYNC)).rejects.toThrow('SYNC_IMAGE_CONFLICT');
  });
  it('preserves PNG, WebP, and originals without decoding',async()=>{
    for(const source of ['data:image/png;base64,AAAA','data:image/webp;base64,AAAA'])
      expect(await imageForSync(source,'compact')).toBe(source);
    const jpeg='data:image/jpeg;base64,AAAA';
    expect(await imageForSync(jpeg,'original')).toBe(jpeg);
  });
});
