import {build,loadEnv} from 'vite';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const mode='p016-v40';
const env=loadEnv(mode,process.cwd(),'VITE_');
if(env.VITE_P016_CHUNKED_CLOUD!=='true' || env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')
  throw Error('Version 40 requires chunked cloud and the Functions backend.');
for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID'])
  if(!env[name])throw Error('Missing local Firebase app configuration: '+name);
await build({mode});
writeFileSync(resolve('dist','parola-p016-build.json'),JSON.stringify({
  versionCode:40,mode,chunkedCloud:true,deleteAccountBackend:'functions'
}));
