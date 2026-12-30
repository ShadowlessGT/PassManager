import {mkdtempSync,writeFileSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {protectLocal} from './lib/p016-test-accounts.mjs';
if(!process.argv[2])throw Error('Encrypted preflight snapshot path required');
const snapshot=JSON.parse(protectLocal(readFileSync(process.argv[2],'utf8'),true));
if(snapshot.project!=='password-manager-parola')throw Error('Unexpected snapshot project');
const source=snapshot.rules.source.files.find(f=>f.name==='firestore.rules').content;
const dir=mkdtempSync(join(tmpdir(),'parola-p022-rules-'));
const before=join(dir,'production.rules');
try{
  writeFileSync(before,source,{flag:'wx'});
  const diff=spawnSync('git',['diff','--no-index','--no-ext-diff','--ignore-space-at-eol','--',before,'firestore.rules'],
    {encoding:'utf8',maxBuffer:8*1024*1024,windowsHide:true});
  if(diff.status!==0 && diff.status!==1)throw Error('Rules comparison failed');
  process.stdout.write(diff.stdout);
}finally{try{unlinkSync(before);}catch{}rmdirSync(dir);}
