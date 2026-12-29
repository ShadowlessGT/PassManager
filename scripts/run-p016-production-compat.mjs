import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {dirname} from 'node:path';
if(!existsSync('tools/p016-production-audit-local/firestore.production.rules'))throw Error('Read-only production rules snapshot required');
const env={...process.env,CI:'true'};
if(!env.JAVA_HOME && existsSync('C:/Program Files/Android/Android Studio/jbr/bin/java.exe'))
  env.JAVA_HOME='C:/Program Files/Android/Android Studio/jbr';
const pathKey=Object.keys(env).find(k=>k.toLowerCase()==='path')||'Path';
env[pathKey]=[dirname(process.execPath),process.env.APPDATA+'/npm',env.JAVA_HOME?env.JAVA_HOME+'/bin':'',env[pathKey]].filter(Boolean).join(';');
const cli=process.env.APPDATA+'/npm/node_modules/firebase-tools/lib/bin/firebase.js';
const callables=process.argv[2]==='--callables';
const rules=process.argv[2]==='--rules';
const args=rules?[cli,'emulators:exec','--project','demo-parola-rules','--config',
  'firebase.p016-emulator.json','--only','firestore','node scripts/test-firestore-rules.mjs']:
  callables?[cli,'emulators:exec','--project','demo-parola-p016-callable','--config',
  'firebase.p016-callable-emulator.json','--only','auth,firestore,functions','node scripts/test-p016-callables.mjs']:
  [cli,'emulators:exec','--project','demo-parola-p016-compat','--config',
  'firebase.p016-compat-emulator.json','--only','firestore','node scripts/test-p016-production-rules-compat.mjs'];
const p=spawnSync(process.execPath,args,
  {env,stdio:'inherit',windowsHide:true});
process.exit(p.status??1);
