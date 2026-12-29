import {createRequire} from 'node:module';
import {join} from 'node:path';
import {googleRest} from './p016-google-rest.mjs';

export const STAGING_ID='parola-manager-staging';
export const STAGING_NUMBER='511375883377';
export async function stagingAccess() {
  const require=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/package.json'));
  const auth=require('./lib/auth.js');
  const account=auth.getProjectDefaultAccount(process.cwd()) || auth.getGlobalDefaultAccount();
  if(!account?.tokens?.refresh_token)throw Error('Firebase CLI login required');
  const cached=account.tokens;
  const token=cached.access_token && cached.expires_at>Date.now()+60000 ? cached :
    await auth.getAccessToken(cached.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
  if(!token?.access_token || token.access_token===cached.refresh_token)throw Error('Firebase CLI credentials require reauthentication');
  const headers={Authorization:'Bearer '+token.access_token};
  async function read(url) {
    if(!url.startsWith('https://firebase.googleapis.com/') && !url.startsWith('https://cloudbilling.googleapis.com/'))
      throw Error('Unsupported staging inspection endpoint');
    for(let attempt=0;attempt<4;attempt++) {
      try {
        const {status,result}=await googleRest(url,{headers});
        if(status===200)return result;
        if(status!==429 && status<500)throw Error('Staging inspection failed: HTTP '+status);
      } catch(error) {
        if(error.message.startsWith('Staging inspection failed:'))throw error;
      }
      await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
    }
    throw Error('Staging inspection unavailable');
  }
  const project=await read('https://firebase.googleapis.com/v1beta1/projects/'+STAGING_ID);
  const billing=await read('https://cloudbilling.googleapis.com/v1/projects/'+STAGING_ID+'/billingInfo');
  if(project.projectId!==STAGING_ID || String(project.projectNumber)!==STAGING_NUMBER || billing.billingEnabled!==false)
    throw Error('Staging identity or free billing guard failed');
  return {headers,read};
}
