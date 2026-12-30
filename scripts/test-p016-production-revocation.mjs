import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
if(process.argv[2]!=='--approved-synthetic-revocation')throw Error('Explicit flag required');
const env=loadEnv('p016-v40',process.cwd(),'VITE_'),a=identities();
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'p016-revoke-check');
let granted=false;
try{
 await authAdmin('grant','operator');granted=true;
 const u=(await signInWithEmailAndPassword(getAuth(app),a.operator.email,a.operator.password)).user;
 assert.equal(u.uid,a.operator.uid);
 const token=await u.getIdToken();
 assert.equal((await httpsCallable(getFunctions(app,'europe-west3'),'getCloudFormatAccess')({uid:a.target.uid})).data.state,'legacy');
 await authAdmin('revoke','operator');granted=false;
 const config=['url = "https://europe-west3-password-manager-parola.cloudfunctions.net/getCloudFormatAccess"',
  'request = "POST"','header = "Content-Type: application/json"','header = '+JSON.stringify('Authorization: Bearer '+token),
  'data-binary = '+JSON.stringify(JSON.stringify({data:{uid:a.target.uid}})),
  'silent','show-error','max-time = 45','write-out = "\\n%{http_code}"'].join('\n')+'\n';
 const p=spawnSync('curl.exe',['--config','-'],{input:config,encoding:'utf8',timeout:50000});
 assert.equal(p.status,0);assert.ok([401,403].includes(Number(p.stdout.slice(p.stdout.lastIndexOf('\n')+1))));
 console.log('PASS live current authorization and revoked-token denial');
}finally{if(granted)await authAdmin('revoke','operator');await deleteApp(app);}
