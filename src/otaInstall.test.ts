import {describe,it,expect,vi} from 'vitest';
import {stageVerifiedOta} from './otaInstall';
import type {OtaRelease} from './otaManifest';
const release={version:'0.7.9'} as OtaRelease;
describe('verified OTA staging',()=>{
  it('preserves the vault before activation',async()=>{
    const order:string[]=[];
    await stageVerifiedOta(release,{
      download:async()=>{order.push('download');return {id:'synthetic',version:release.version};},
      preserve:async()=>{order.push('preserve');},activate:async()=>{order.push('activate');}
    });
    expect(order).toEqual(['download','preserve','activate']);
  });
  it('never activates a mismatched download or failed preservation',async()=>{
    const activate=vi.fn(),preserve=vi.fn(async()=>{throw Error('storage');});
    await expect(stageVerifiedOta(release,{download:async()=>({id:'x',version:'wrong'}),preserve,activate})).rejects.toThrow();
    expect(preserve).not.toHaveBeenCalled();
    await expect(stageVerifiedOta(release,{download:async()=>({id:'x',version:release.version}),preserve,activate})).rejects.toThrow('storage');
    expect(activate).not.toHaveBeenCalled();
  });
});
