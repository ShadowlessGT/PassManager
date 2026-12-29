import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=join(process.env.LOCALAPPDATA,'ParolaStaging');
const file=join(dir,'test-accounts.dpapi');
export function protectLocal(input,decrypt=false) {
  const root=fileURLToPath(new URL('../../',import.meta.url));
  const output=join(root,'tools/p016-staging-local/dpapi');
  const dll=join(output,'p016-dpapi.dll');
  if(!existsSync(dll)) {
    const build=spawnSync('dotnet',['build',join(root,'scripts/p016-dpapi/p016-dpapi.csproj'),'--ignore-failed-sources','-o',output],{encoding:'utf8',windowsHide:true,timeout:120000});
    if(build.status!==0)throw Error('Local DPAPI helper build failed');
  }
  const p=spawnSync('dotnet',[dll,decrypt?'unprotect':'protect'],{input,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:64*1024*1024});
  if(p.status!==0)throw Error('Local DPAPI operation failed');
  return p.stdout.trim();
}
export function testAccounts(create=false) {
  if(existsSync(file))return JSON.parse(protectLocal(readFileSync(file,'utf8'),true));
  if(!create)throw Error('Local staging test accounts not provisioned');
  mkdirSync(dir,{recursive:true});
  const identity=spawnSync('whoami.exe',[],{encoding:'utf8'}).stdout.trim();
  if(!identity)throw Error('Cannot determine Windows identity');
  const acl=spawnSync('icacls.exe',[dir,'/inheritance:r','/grant:r',identity+':(OI)(CI)F'],{encoding:'utf8',windowsHide:true});
  if(acl.status!==0)throw Error('Cannot restrict staging credential directory');
  const accounts=Object.fromEntries(['operator','target','control'].map(role=>[role,{
    uid:'p016-'+randomBytes(16).toString('hex'),email:'parola-p016-'+role+'@example.com',password:randomBytes(32).toString('base64url')}]));
  writeFileSync(file,protectLocal(JSON.stringify(accounts)),{flag:'wx'});
  return accounts;
}
