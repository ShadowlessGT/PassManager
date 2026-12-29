import {createRequire} from 'node:module';
import {join} from 'node:path';
import {googleRest} from './p016-google-rest.mjs';

export const PRODUCTION_ID='password-manager-parola';
export async function productionReadAccess() {
  const require=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/package.json'));
  const auth=require('./lib/auth.js');
  const account=auth.getProjectDefaultAccount(process.cwd())||auth.getGlobalDefaultAccount();
  if(!account?.tokens?.refresh_token)throw Error('Firebase CLI authentication required');
  const cached=account.tokens;
  const token=cached.access_token && cached.expires_at>Date.now()+60000 ? cached :
    await auth.getAccessToken(cached.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
  if(!token?.access_token || token.access_token===cached.refresh_token)throw Error('Firebase CLI reauthentication required');
  const headers={Authorization:'Bearer '+token.access_token};
  const r=await googleRest('https://firebase.googleapis.com/v1beta1/projects/'+PRODUCTION_ID,{headers});
  if(r.status!==200 || r.result.projectId!==PRODUCTION_ID)throw Error('Unexpected production project');
  return {headers,project:r.result};
}
