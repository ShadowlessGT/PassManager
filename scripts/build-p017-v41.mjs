import {build,loadEnv} from 'vite';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Local unsigned candidate only. This script never deploys or signs.
const mode='p016-v40',env=loadEnv(mode,process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!=='password-manager-parola' || env.VITE_P016_CHUNKED_CLOUD!=='true' ||
  env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')throw Error('Production candidate configuration missing');
for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_APP_ID'])
  if(!env[name])throw Error('Missing Firebase configuration: '+name);
if(existsSync('.env.p016-staging.local')) {
  const staging=Object.fromEntries(readFileSync('.env.p016-staging.local','utf8').split(/\r?\n/)
    .filter(line=>line.includes('=')).map(line=>[line.slice(0,line.indexOf('=')),line.slice(line.indexOf('=')+1)]));
  for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_APP_ID'])
    if(staging[name] && env[name]===staging[name])throw Error('Staging configuration in candidate');
}
process.env.VITE_P017_RELEASE_CANDIDATE='true';
await build({mode,build:{outDir:'dist-p017-v41',emptyOutDir:true}});
writeFileSync(resolve('dist-p017-v41','parola-p017-build.json'),JSON.stringify({versionCode:41,versionName:'0.7.23',
  mode,incrementalCandidate:true,publication:false}));
