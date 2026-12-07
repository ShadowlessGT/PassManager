import {describe,expect,it,vi} from 'vitest';
vi.mock('./cloud',()=>({cloudConfigured:false}));
import {blankEntry,newVault} from './types';
import {DEFAULT_PREFERENCES} from './preferences';
import {backupData,applyBackupSettings,preserveLocalImages,cloudFailure} from './backupSettings';
import {deriveVaultKey,encryptVault,decryptVault,newSalt} from './crypto';
import {validCachedGrant} from './license';
describe('portable encrypted backup',()=>{
 it('excludes images in every lifecycle state and keeps all text, history, categories and settings',async()=>{
   const entries=[{...blankEntry(),title:'QA account',password:'synthetic-secret',notes:'note',images:['data:image/png;base64,'+'A'.repeat(1_100_000)],categories:['Test']},{...blankEntry(),title:'Archived',images:['data:image/jpeg;base64,AAAA'],lifecycle:{state:'archived' as const,changedAt:1}}];
   const vault={...newVault(),entries,categories:[{id:'cat',name:'Test',icon:'folder',color:'#123456'}]};
   const prefs={...DEFAULT_PREFERENCES,appearance:'dark' as const,categoryColumns:3 as const,language:'tr' as const,selfDestructEnabled:true,screenshotsAllowed:true};
   const text=backupData(vault,prefs,false),full=backupData(vault,prefs,true);
   expect(text.entries.every(e=>e.images.length===0)).toBe(true);
   expect(text.entries[0].notes).toBe('note');expect(text.categories).toEqual(vault.categories);
   expect(text.backupSettings?.categoryColumns).toBe(3);expect(text.backupSettings?.language).toBe('tr');
   expect(text.backupSettings).not.toHaveProperty('selfDestructEnabled');expect(text.backupSettings).not.toHaveProperty('screenshotsAllowed');
   expect(full.entries[0].images).toEqual(entries[0].images);expect(vault.entries[0].images).toHaveLength(1);
   const salt=newSalt(),key=await deriveVaultKey('synthetic test master',salt);
   const [small,big]=await Promise.all([encryptVault(text,key,salt),encryptVault(full,key,salt)]);
   expect(small.ciphertext.length).toBeLessThan(900000);expect(big.ciphertext.length).toBeGreaterThan(900000);
   expect(await decryptVault(small,key)).toEqual(text);
   expect(await decryptVault(big,key)).toEqual(full);
 });
 it('restores portable settings without altering local permissions or destructive controls',()=>{
   const result=applyBackupSettings(DEFAULT_PREFERENCES,{appearance:'light',categoryColumns:3,language:'tr',selfDestructEnabled:true,screenshotsAllowed:true,wifiSuggestionsEnabled:true});
   expect(result.appearance).toBe('light');expect(result.categoryColumns).toBe(3);expect(result.language).toBe('tr');
   expect(result.selfDestructEnabled).toBe(false);expect(result.screenshotsAllowed).toBe(false);expect(result.wifiSuggestionsEnabled).toBe(false);
 });
 it('preserves local images by stable entry id and not by title',()=>{
   const one={...blankEntry(),title:'same',images:['local image']};
   const two={...blankEntry(),title:'same',images:['different image']};
   const local={...newVault(),entries:[one,two]};
   const remote=backupData({...local,entries:[one]},DEFAULT_PREFERENCES,false);
   expect(preserveLocalImages(remote,local).entries[0].images).toEqual(one.images);
   expect(preserveLocalImages({...remote,entries:[{...remote.entries[0],id:'different'}]},local).entries[0].images).toEqual([]);
   expect(preserveLocalImages(backupData(local,DEFAULT_PREFERENCES,true),local).entries[1].images).toEqual(two.images);
 });
 it('shows a useful error rather than incorrectly diagnosing every failure as permissions',()=>{
   expect(cloudFailure({code:'permission-denied'},'upload')).toContain('verweigert');
   expect(cloudFailure({code:'unavailable'},'upload')).toContain('nicht erreichbar');
   expect(cloudFailure(new Error('CLOUD_TOO_LARGE'),'upload')).toContain('Cloud-Limit');
   expect(cloudFailure(new Error('CLOUD_CONFLICT'),'upload')).toContain('inzwischen geändert');
 });
});
describe('verified offline Ultra grant',()=>{
 const now=1700000000000;
 const grant={uid:'qa1',verifiedAt:now-1000,grant:{active:true,lifetime:true,expiresAt:null,source:'google_play'}};
 it('accepts only a recent verified grant for the same authenticated UID',()=>{
  expect(validCachedGrant(grant,'qa1',now)?.cached).toBe(true);
  expect(validCachedGrant(grant,'qa2',now)).toBeNull();
  expect(validCachedGrant({...grant,verifiedAt:now-8*86400000},'qa1',now)).toBeNull();
  expect(validCachedGrant({...grant,verifiedAt:now+1},'qa1',now)).toBeNull();
  expect(validCachedGrant({...grant,grant:{...grant.grant,source:'fake'}},'qa1',now)).toBeNull();
  expect(validCachedGrant({...grant,grant:{...grant.grant,lifetime:false,expiresAt:now-1}},'qa1',now)).toBeNull();
 });
});
