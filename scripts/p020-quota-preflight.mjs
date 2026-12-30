import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const {headers,project}=await productionReadAccess();
const get=async url=>{try{return await googleRest(url,{headers});}catch{return {status:'transport-or-response-unavailable',result:{}};}};
const billing=await get('https://cloudbilling.googleapis.com/v1/projects/'+PRODUCTION_ID+'/billingInfo');
const account=billing.result.billingAccountName;
let budgets={status:'billing account unavailable'};
if(/^billingAccounts\/[A-Z0-9-]+$/.test(account||'')){
  const b=await get('https://billingbudgets.googleapis.com/v1/'+account+'/budgets');
  budgets=b.status===200?{status:200,more:!!b.result.nextPageToken,budgets:(b.result.budgets||[])
    .filter(x=>!x.budgetFilter?.projects?.length || x.budgetFilter.projects.includes('projects/'+project.projectNumber))
    .map(x=>({name:x.name,filter:x.budgetFilter,thresholds:x.thresholdRules?.map(t=>t.thresholdPercent),
      hasNotifications:!!x.notificationsRule}))}:{status:b.status};
}
const quotas={};
for(const service of ['firestore.googleapis.com','cloudfunctions.googleapis.com','run.googleapis.com']){
  const r=await get('https://serviceusage.googleapis.com/v1/projects/'+project.projectNumber+'/services/'+service+'/consumerQuotaMetrics');
  quotas[service]=r.status===200?{status:200,more:!!r.result.nextPageToken,
    metrics:(r.result.metrics||[]).map(m=>({metric:m.metric,limits:m.consumerQuotaLimits?.map(l=>({unit:l.unit,
      values:l.quotaBuckets?.map(b=>({effectiveLimit:b.effectiveLimit,dimensions:b.dimensions}))}))}))}:{status:r.status};
}
const secrets=await get('https://secretmanager.googleapis.com/v1/projects/'+PRODUCTION_ID+'/secrets');
const counts={};
for(const collection of ['cloudFormatAccess','incrementalAccess','incrementalQualificationAccounts']){
  for(const state of collection==='incrementalQualificationAccounts'?[null]:['enabled','frozen']){
    try{
      const structuredQuery={from:[{collectionId:collection}],...(state?{where:{fieldFilter:{field:{fieldPath:'state'},op:'EQUAL',value:{stringValue:state}}}}:{})};
      const r=await googleRest('https://firestore.googleapis.com/v1/projects/'+PRODUCTION_ID+'/databases/(default)/documents:runAggregationQuery',
        {method:'POST',headers,body:{structuredAggregationQuery:{structuredQuery,aggregations:[{alias:'count',count:{}}]}}});
      const rows=Array.isArray(r.result)?r.result:[r.result];
      counts[collection+':'+(state||'all')]=r.status===200?rows.find(x=>x.result?.aggregateFields?.count)?.result.aggregateFields.count.integerValue??'unknown':r.status;
    }catch{counts[collection+':'+(state||'all')]='unavailable';}
  }
}
console.log(JSON.stringify({budgets,quotas,counts,secretMetadata:secrets.status===200?
  {status:200,more:!!secrets.result.nextPageToken,names:(secrets.result.secrets||[]).map(s=>s.name.split('/').at(-1))}:{status:secrets.status}},null,2));
