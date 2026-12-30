import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
if(process.argv[2]!=='--approved-production-deployment')throw Error('Explicit production approval flag required');
const {headers}=await productionReadAccess();
const db='https://firestore.googleapis.com/v1/projects/'+PRODUCTION_ID+'/databases/(default)';
const base=db+'/collectionGroups/';
async function call(url,options={}){const r=await googleRest(url,{headers,...options});if(r.status<200||r.status>=300)throw Error('Firestore admin HTTP '+r.status);return r.result;}
const indexes=await call(base+'chunkStaging/indexes');
if(!(indexes.indexes||[]).some(i=>i.state==='READY'&&i.fields?.[0]?.fieldPath==='state'&&i.fields?.[1]?.fieldPath==='createdAt'))throw Error('Composite index not ready');
const fields=[['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext']];
const list=async()=> (await call(db+'/operations')).operations||[];
const pending=await list();
for(const o of pending.filter(o=>!o.done))if(!fields.some(([g,f])=>o.metadata?.field===`projects/${PRODUCTION_ID}/databases/(default)/collectionGroups/${g}/fields/${f}`))throw Error('Unrelated Firestore operation active');
for(const [g,f] of fields){
 const url=base+g+'/fields/'+encodeURIComponent(f);
 const field=await call(url);
 const active=pending.some(o=>!o.done&&o.metadata?.field===`projects/${PRODUCTION_ID}/databases/(default)/collectionGroups/${g}/fields/${f}`);
 if(active){console.log('Already processing',g);continue;}
 if(field.indexConfig&&field.indexConfig.usesAncestorConfig!==true && !(field.indexConfig.indexes||[]).length){console.log('Already exempt',g);continue;}
 if(field.indexConfig?.usesAncestorConfig!==true)throw Error('Unexpected field index configuration');
 const op=await call(url+'?updateMask=indexConfig',{method:'PATCH',body:{indexConfig:{indexes:[]}}});
 if(op.error)throw Error('Field update failed');console.log('Requested field exemption',g);
}
for(let i=0;i<180;i++){
 const ops=await list();
 if(ops.some(o=>o.error && fields.some(([g,f])=>o.metadata?.field?.endsWith('/'+g+'/fields/'+f))))throw Error('Field operation failed');
 const states=await Promise.all(fields.map(async([g,f])=>{const x=await call(base+g+'/fields/'+encodeURIComponent(f));return !!x.indexConfig&&x.indexConfig.usesAncestorConfig!==true&&!(x.indexConfig.indexes||[]).length;}));
 if(states.every(Boolean)&&!ops.some(o=>!o.done&&fields.some(([g,f])=>o.metadata?.field?.endsWith('/'+g+'/fields/'+f)))){console.log('PASS all field exemptions confirmed');process.exit(0);}
 await new Promise(r=>setTimeout(r,15000));
}
throw Error('Field updates not yet confirmed; inspect before retry');
