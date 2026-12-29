import {build,loadEnv} from 'vite';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {STAGING_ID} from './lib/p016-staging-guard.mjs';

const mode='p016-staging';
const env=loadEnv(mode,process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==STAGING_ID || env.VITE_P016_CHUNKED_CLOUD!=='true' ||
  env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')throw Error('Invalid isolated staging configuration');
for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_APP_ID'])
  if(!env[name])throw Error('Missing staging configuration: '+name);
const local=Object.fromEntries(readFileSync('.env.p016-staging.local','utf8').split(/\r?\n/)
  .filter(line=>line.includes('=')).map(line=>[line.slice(0,line.indexOf('=')),line.slice(line.indexOf('=')+1)]));
for(const name of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID'])
  if(!local[name] || env[name]!==local[name])throw Error('Staging configuration override rejected');
await build({mode,build:{outDir:'dist-p016-staging',emptyOutDir:true}});
writeFileSync(resolve('dist-p016-staging','parola-staging-build.json'),JSON.stringify({projectId:STAGING_ID,mode}));
