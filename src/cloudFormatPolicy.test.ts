import {describe,expect,it} from 'vitest';
import {cloudFormatMode} from './cloudFormatPolicy';
describe('account cloud format',()=>{
  it('defaults to legacy without an explicit server grant',()=>{
    for(const state of [undefined,null,'legacy','frozen','invalid'])expect(cloudFormatMode(state,false)).toBe('legacy');
  });
  it('requires an enabled grant and freezes migrated accounts on revocation',()=>{
    expect(cloudFormatMode('enabled',false)).toBe('chunked');
    expect(cloudFormatMode('enabled',true)).toBe('chunked');
    for(const state of [undefined,'frozen','invalid'])expect(cloudFormatMode(state,true)).toBe('read-only');
  });
});
