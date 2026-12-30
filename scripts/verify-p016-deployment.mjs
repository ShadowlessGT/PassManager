import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const names=process.argv.slice(2);
const allowed=['deleteOwnAccount','getCloudFormatAccess','setCloudFormatAccess','cleanupOwnChunkStaging','pruneOwnChunkGeneration'];
if(!names.length||names.some(n=>!allowed.includes(n)))throw Error('Explicit function names required');
const {headers}=await productionReadAccess();
for(const name of names){
 const r=await googleRest('https://cloudfunctions.googleapis.com/v2/projects/'+PRODUCTION_ID+'/locations/europe-west3/functions/'+name,{headers});
 if(r.status!==200||r.result.state!=='ACTIVE'||r.result.buildConfig?.runtime!=='nodejs22')throw Error(name+' not ACTIVE on Node 22');
 console.log(JSON.stringify({name,state:r.result.state,runtime:r.result.buildConfig.runtime,updated:r.result.updateTime,maxInstances:r.result.serviceConfig?.maxInstanceCount}));
}
