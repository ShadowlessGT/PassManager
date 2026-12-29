import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {protectLocal} from './lib/p016-test-accounts.mjs';

// Local preparation only. This script never contacts Firebase or creates cloud users.
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification');
const secretFile=join(dir,'accounts.dpapi'),planFile=join(dir,'identity-plan.json');
mkdirSync(dir,{recursive:true});
const who=spawnSync('whoami.exe',[],{encoding:'utf8'}).stdout.trim();
if(!who)throw Error('Cannot determine Windows identity');
const acl=spawnSync('icacls.exe',[dir,'/inheritance:r','/grant:r',who+':(OI)(CI)F'],{encoding:'utf8',windowsHide:true});
if(acl.status!==0)throw Error('Cannot restrict local account directory');
let accounts;
if(existsSync(secretFile))accounts=JSON.parse(protectLocal(readFileSync(secretFile,'utf8'),true));
else {
  accounts=Object.fromEntries(['operator','target'].map(role=>{
    const id=randomBytes(12).toString('hex');
    return [role,{uid:'p016-test-'+role+'-'+id,email:'parola-p016-'+role+'-'+id+'@example.com',password:randomBytes(32).toString('base64url')}];
  }));
  writeFileSync(secretFile,protectLocal(JSON.stringify(accounts)),{flag:'wx'});
}
const plan={project:'password-manager-parola',status:'LOCAL ONLY - approval required',accounts:Object.fromEntries(
  Object.entries(accounts).map(([role,a])=>[role,{uid:a.uid,email:a.email,claim:role==='operator'?'parolaCloudMigrationAdmin=true':null}]))};
writeFileSync(planFile,JSON.stringify(plan,null,2));
console.log('Synthetic identities prepared locally. No Firebase accounts or permissions were created.');
console.log('Review identity-plan.json in the ParolaProductionQualification local profile directory.');
