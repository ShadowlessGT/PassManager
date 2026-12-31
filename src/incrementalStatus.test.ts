import {describe,expect,it} from 'vitest';
import {resolveIncrementalStatus} from './incrementalStatus';
import {backupMatches} from './ExternalBackupCheck';
import type {VaultData} from './types';

describe('P0.20 cloud status and backup gate',()=>{
  it('never interprets a head as permission to write',()=>{
    expect(resolveIncrementalStatus('frozen',true)).toBe('frozen');
    expect(resolveIncrementalStatus('frozen',false)).toBe('frozen');
    expect(resolveIncrementalStatus(undefined,true)).toBe('active');
    expect(resolveIncrementalStatus(undefined,false)).toBe('available');
    expect(resolveIncrementalStatus('enabled',true)).toBe('active');
    expect(resolveIncrementalStatus('enabled',false)).toBe('available');
  });
  it('requires matching portable settings for the migration backup',()=>{
    const local={version:1,entries:[],backupSettings:{language:'de',appearance:'dark'}} as unknown as VaultData;
    expect(backupMatches(structuredClone(local),local)).toBe(true);
    expect(backupMatches({...local,backupSettings:undefined},local)).toBe(false);
    expect(backupMatches({...local,backupSettings:{...local.backupSettings,appearance:'light'} as VaultData['backupSettings']},local)).toBe(false);
    const extended={...local,backupSettings:{...local.backupSettings,screenOffLock:true} as VaultData['backupSettings']};
    expect(backupMatches(extended,local)).toBe(true);
  });
});
