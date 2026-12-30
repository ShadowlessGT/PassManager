import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
if(process.argv[2]!=='--approved-synthetic-freeze')throw Error('Explicit synthetic freeze flag required');
const a=identities(),env=loadEnv('p016-v40',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'freeze-synthetic');
try{
 const u=(await signInWithEmailAndPassword(getAuth(app),a.operator.email,a.operator.password)).user;
 if(u.uid!==a.operator.uid)throw Error('Wrong operator');
 const fn=getFunctions(app,'europe-west3');
 const state=(await httpsCallable(fn,'getCloudFormatAccess')({uid:a.target.uid})).data;
 if(state.state==='enabled')await httpsCallable(fn,'setCloudFormatAccess')({uid:a.target.uid,state:'frozen',expectedRevision:state.revision});
 console.log('PASS synthetic target frozen');
}finally{
 await authAdmin('revoke','operator');
 await deleteApp(app);
}
