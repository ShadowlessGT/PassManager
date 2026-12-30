import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const {headers}=await productionReadAccess();
const state=await googleRest('https://serviceusage.googleapis.com/v1/projects/'+PRODUCTION_ID+'/services/monitoring.googleapis.com',{headers});
if(state.status!==200||state.result.state!=='ENABLED'){
 console.log('Monitoring unavailable; no service enabled. Actual usage unverified.');process.exit(0);
}
const start='2026-12-29T21:45:00Z',end=new Date().toISOString();
const names=['deleteOwnAccount','getCloudFormatAccess','setCloudFormatAccess','cleanupOwnChunkStaging','pruneOwnChunkGeneration'];
const services=[];
for(const name of names){
 const r=await googleRest('https://cloudfunctions.googleapis.com/v2/projects/'+PRODUCTION_ID+'/locations/europe-west3/functions/'+name,{headers});
 if(r.status===200&&r.result.serviceConfig?.service)services.push(r.result.serviceConfig.service.split('/').at(-1));
}
async function metric(filter){
 const base='https://monitoring.googleapis.com/v3/projects/'+PRODUCTION_ID+'/timeSeries';
 const q=new URLSearchParams({filter, 'interval.startTime':start,'interval.endTime':end,
  'aggregation.alignmentPeriod':'3600s','aggregation.perSeriesAligner':'ALIGN_SUM','view':'FULL','pageSize':'1000'});
 let sum=0,points=0;
 do{
  const r=await googleRest(base+'?'+q,{headers});
  if(r.status!==200)return {http:r.status};
  for(const series of r.result.timeSeries||[])for(const p of series.points||[]){
   sum+=Number(p.value?.int64Value||p.value?.doubleValue||0);points++;
  }
  if(r.result.nextPageToken)q.set('pageToken',r.result.nextPageToken);else break;
 }while(true);
 return {sum,points};
}
const results={};
for(const kind of ['read_count','write_count','delete_count'])
 results[kind]=await metric('metric.type="firestore.googleapis.com/document/'+kind+'"');
results.functions={};
for(const service of services)
 results.functions[service]=await metric('metric.type="run.googleapis.com/request_count" AND resource.type="cloud_run_revision" AND resource.labels.service_name="'+service+'"');
console.log(JSON.stringify({start,end,scope:'project-wide Firestore; named function services; hourly aligned, potentially delayed',results},null,2));
