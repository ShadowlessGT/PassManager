import {build,loadEnv} from 'vite';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

// Local candidate only. No deployment or signing occurs here.
const mode='p016-v40',env=loadEnv(mode,process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!=='password-manager-parola' || env.VITE_P016_CHUNKED_CLOUD!=='true' ||
  env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')throw Error('Production candidate configuration missing');
for(const key of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_APP_ID'])
  if(!env[key])throw Error('Missing Firebase configuration: '+key);
const gradle=await import('node:fs/promises').then(fs=>fs.readFile('android/app/build.gradle','utf8'));
const match=gradle.match(/if \(project\.hasProperty\('p018Candidate'\)\)\s*\{\s*versionCode (\d+)\s*versionName "([^"]+)"/);
if(!match)throw Error('Candidate version missing');
const sourceSha256=execFileSync(process.execPath,['scripts/p018-source-hash.mjs'],{encoding:'utf8'}).trim();
process.env.VITE_P017_RELEASE_CANDIDATE='true';
process.env.VITE_PAROLA_BUILD_CODE=match[1];
process.env.VITE_PAROLA_BUILD_VERSION=match[2];
await build({mode,build:{outDir:'dist-p018-v42',emptyOutDir:true}});
writeFileSync(resolve('dist-p018-v42','parola-p018-build.json'),JSON.stringify({versionCode:Number(match[1]),
  versionName:match[2],sourceSha256,mode,incrementalCandidate:true,publication:false}));
