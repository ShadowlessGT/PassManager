import {describe,expect,it} from 'vitest';
import {pageName,searchSettings,SETTINGS_PAGES} from './settingsCatalog';
import {translatedInfo} from './settingsInfoTranslations';
import {INFO} from './SettingInfo';
import {SUPPORTED_LANGUAGES} from './i18n';
import {backupMatches} from './ExternalBackupCheck';
import type {VaultData,VaultEntry} from './types';

describe('settings navigation and local backup verification',()=>{
  it('finds settings by synonyms and supported language terms',()=>{
    expect(searchSettings('fingerabdruck','de').map(x=>x.id)).toContain('unlock');
    expect(searchSettings('huella','es').map(x=>x.id)).toContain('unlock');
    expect(searchSettings('指紋','ja').map(x=>x.id)).toContain('unlock');
    expect(searchSettings('   ','de')).toEqual([]);
    expect(searchSettings('unfindable phrase','en')).toEqual([]);
  });
  it('provides category names and explanations for every supported language',()=>{
    for(const {code} of SUPPORTED_LANGUAGES){
      for(const page of SETTINGS_PAGES)expect(pageName(page,code)).toBeTruthy();
      if(code!=='en'&&code!=='de')for(let i=0;i<Object.keys(INFO).length;i++)expect(translatedInfo(code,i)).toBeTruthy();
    }
  });
  it('rejects missing or changed images and partial backups',()=>{
    const entry={id:'demo',title:'Example',images:['synthetic-image']} as VaultEntry;
    const vault:VaultData={version:1,entries:[entry]};
    expect(backupMatches(structuredClone(vault),vault)).toBe(true);
    expect(backupMatches({...vault,backupWithoutImages:true},vault)).toBe(false);
    expect(backupMatches({...vault,entries:[{...entry,images:[]}]},vault)).toBe(false);
    expect(backupMatches({...vault,entries:[]},vault)).toBe(false);
  });
});
