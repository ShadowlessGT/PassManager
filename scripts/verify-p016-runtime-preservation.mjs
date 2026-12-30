import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {protectLocal} from './lib/p016-test-accounts.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');
const f=readdirSync(dir).filter(n=>n.endsWith('.dpapi')).sort().at(-1);
const old=JSON.parse(protectLocal(readFileSync(join(dir,f),'utf8'),true)).function;
const {headers}=await productionReadAccess();
const r=await googleRest('https://cloudfunctions.googleapis.com/v2/projects/'+PRODUCTION_ID+'/locations/europe-west3/functions/deleteOwnAccount',{headers});
if(r.status!==200)throw Error('Function lookup failed');
const live=r.result;
const checks={
 runtime:old.buildConfig.runtime===live.buildConfig.runtime,
 identity:old.serviceConfig.serviceAccountEmail===live.serviceConfig.serviceAccountEmail,
 secrets:JSON.stringify(old.serviceConfig.secretEnvironmentVariables||[])===JSON.stringify(live.serviceConfig.secretEnvironmentVariables||[]),
 ingress:old.serviceConfig.ingressSettings===live.serviceConfig.ingressSettings,
 envValues:Object.entries(old.serviceConfig.environmentVariables||{}).every(([k,v])=>live.serviceConfig.environmentVariables?.[k]===v),
 onlyManagedAdditions:Object.keys(live.serviceConfig.environmentVariables||{}).every(k=>k in (old.serviceConfig.environmentVariables||{})||k==='FUNCTION_REGION')
};
console.log(JSON.stringify(checks));
if(Object.values(checks).some(v=>!v))process.exitCode=1;
