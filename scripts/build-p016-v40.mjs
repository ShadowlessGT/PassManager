import {build,loadEnv} from 'vite';
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';

const mode='p016-v40';
const env=loadEnv(mode,process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!=='password-manager-parola')
  throw Error('Production V40 build requires the production Firebase project.');
if(env.VITE_P016_CHUNKED_CLOUD!=='true' || env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')
  throw Error('Version 40 requires chunked cloud and the Functions backend.');
for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID'])
  if(!env[name])throw Error('Missing local Firebase app configuration: '+name);
if(existsSync('.env.p016-staging.local')) {
  const staging=Object.fromEntries(readFileSync('.env.p016-staging.local','utf8').split(/\r?\n/)
    .filter(line=>line.includes('=')).map(line=>[line.slice(0,line.indexOf('=')),line.slice(line.indexOf('=')+1)]));
  for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_APP_ID'])
    if(staging[name] && env[name]===staging[name])throw Error('Staging configuration in production build');
}
await build({mode});
writeFileSync(resolve('dist','parola-p016-build.json'),JSON.stringify({
  versionCode:40,mode,chunkedCloud:true,deleteAccountBackend:'functions'
}));
