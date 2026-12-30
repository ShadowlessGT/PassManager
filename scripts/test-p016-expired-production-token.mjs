// Explicit production qualification. No token is written to disk.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
if(process.argv[2]!=='--approved-synthetic-expiry')throw Error('Explicit qualification flag required');
const env=loadEnv('p016-v40',process.cwd(),'VITE_'),a=identities();
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const statusFile=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','expiry-status.json');
const status=(state,extra={})=>writeFileSync(statusFile,JSON.stringify({state,at:new Date().toISOString(),...extra}));
function call(token){
 const config=['url = "https://europe-west3-password-manager-parola.cloudfunctions.net/getCloudFormatAccess"',
  'request = "POST"','header = "Content-Type: application/json"','header = '+JSON.stringify('Authorization: Bearer '+token),
  'data-binary = '+JSON.stringify(JSON.stringify({data:{uid:a.target.uid}})),
  'silent','show-error','max-time = 45','write-out = "\\n%{http_code}"'].join('\n')+'\n';
 const p=spawnSync('curl.exe',['--config','-'],{input:config,encoding:'utf8',timeout:50000});
 if(p.status!==0)throw Error('Callable transport failed');
 return Number(p.stdout.slice(p.stdout.lastIndexOf('\n')+1));
}
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'p016-expiry');
let granted=false;
try{
 await authAdmin('grant','operator');granted=true;
 const u=(await signInWithEmailAndPassword(getAuth(app),a.operator.email,a.operator.password)).user;
 assert.equal(u.uid,a.operator.uid);
 const token=await u.getIdToken(),claims=(await u.getIdTokenResult()).claims;
 assert.equal(claims.aud,PRODUCTION_ID);assert.equal(claims.parolaCloudMigrationAdmin,true);
 assert.equal(call(token),200);
 await authAdmin('revoke','operator');granted=false;
 assert.ok([401,403].includes(call(token)));
 const delay=Number(claims.exp)*1000-Date.now()+65000;
 assert.ok(delay>0&&delay<3700000);
 status('waiting',{expiresAt:new Date(Number(claims.exp)*1000).toISOString()});
 await new Promise(r=>setTimeout(r,delay));
 assert.equal(call(token),401);
 status('passed',{expiredHttp:401,revokedTokenDenied:true});
}catch(e){status('failed',{error:e.code||e.name});process.exitCode=1;}
finally{
 if(granted)try{await authAdmin('revoke','operator');}catch{status('revocation-unconfirmed');process.exitCode=1;}
 await deleteApp(app);
}
