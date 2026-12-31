import {describe,expect,it} from 'vitest';
import {cloudSettingsMode} from './cloudSettingsView';

describe('cloud settings display',()=>{
  it('uses the legacy view only when incremental sync is disabled',()=>{
    expect(cloudSettingsMode(false,'a',{uid:'a',state:'active'},'a')).toBe('legacy');
  });
  it('does not display another account status after switching accounts',()=>{
    expect(cloudSettingsMode(true,'b',{uid:'a',state:'active'},'a')).toBe('unknown');
    expect(cloudSettingsMode(true,null,{uid:'a',state:'active'},'a')).toBe('unknown');
  });
  it('shows confirmed activity and respects a frozen account',()=>{
    expect(cloudSettingsMode(true,'a',null,'a')).toBe('active');
    expect(cloudSettingsMode(true,'a',{uid:'a',state:'frozen'},'a')).toBe('frozen');
  });
  it('keeps unconfirmed states distinct',()=>{
    expect(cloudSettingsMode(true,'a',{uid:'a',state:'available'},null)).toBe('available');
    expect(cloudSettingsMode(true,'a',{uid:'a',state:'not-authorized'},null)).toBe('not-authorized');
  });
});
