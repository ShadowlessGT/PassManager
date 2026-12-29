import {afterEach,describe,expect,it,vi} from 'vitest';
import {readCloudState,setCloudConsent,writeCloudState} from './backupStatus';

afterEach(()=>vi.unstubAllGlobals());
describe('cloud consent after upgrade and import',()=>{
  it('requires fresh explicit consent and keeps imports paused',()=>{
    const values=new Map<string,string>();
    vi.stubGlobal('localStorage',{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)});
    values.set('parola.backup-status-v1:user',JSON.stringify({enabled:true,fullConsent:true,revision:'old'}));
    expect(readCloudState('user').enabled).toBe(false);
    writeCloudState('user',{enabled:true,fullConsent:true,revision:'old',savedAt:1,count:2});
    expect(readCloudState('user').enabled).toBe(false);
    setCloudConsent('user',true);
    expect(readCloudState('user').enabled).toBe(true);
    setCloudConsent('user',false);
    expect(readCloudState('user').enabled).toBe(false);
  });
});
