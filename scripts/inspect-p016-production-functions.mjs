import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
import ts from 'typescript';
import {googleRest} from './lib/p016-google-rest.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';

// Read deployed source archives in memory. Never print URLs, credentials or source.
const {headers}=await productionReadAccess();
const allowed=['adminCreateGiftCodes','redeemGiftCode','verifyPlayPurchase','deleteOwnAccount','billingReadiness','refreshPlayEntitlement',
  'getCloudFormatAccess','setCloudFormatAccess','cleanupOwnChunkStaging','pruneOwnChunkGeneration'];
const names=process.argv.length>2?process.argv.slice(2):allowed;
if(names.some(n=>!allowed.includes(n)))throw Error('Unexpected function');
const cache=new Map(),result={};
function exportsOf(source) {
  const ast=ts.createSourceFile('index.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),out={};
  for(const statement of ast.statements) {
    const e=statement.expression;
    if(e && ts.isBinaryExpression(e) && ts.isPropertyAccessExpression(e.left) && e.left.expression.getText(ast)==='exports')
      out[e.left.name.text]=statement.getText(ast).replace(/\r\n/g,'\n').trim();
  }
  return out;
}
const localIndex=exportsOf(readFileSync('functions/index.js','utf8'));
const localFiles=readdirSync('functions').filter(n=>n.endsWith('.js') && n!=='index.js' && !n.endsWith('.test.js'));
for(const name of names) {
  const url='https://cloudfunctions.googleapis.com/v2/projects/'+PRODUCTION_ID+'/locations/europe-west3/functions/'+name;
  const r=await googleRest(url,{headers});
  const s=r.result.buildConfig?.source?.storageSource || r.result.buildConfig?.sourceProvenance?.resolvedStorageSource;
  if(r.status!==200 || !s?.bucket || !s?.object){result[name]={source:'unavailable',status:r.status};continue;}
  const key=[s.bucket,s.object,s.generation||''].join('/');
  if(!cache.has(key)) {
    const uri='https://storage.googleapis.com/storage/v1/b/'+encodeURIComponent(s.bucket)+'/o/'+encodeURIComponent(s.object)+
      '?alt=media'+(s.generation?'&generation='+encodeURIComponent(s.generation):'');
    const config=['url = '+JSON.stringify(uri),'header = '+JSON.stringify('Authorization: '+headers.Authorization),
      'silent','show-error','fail','max-time = 60'].join('\n')+'\n';
    const p=spawnSync('curl.exe',['--config','-'],{input:config,timeout:65000,maxBuffer:64*1024*1024});
    if(p.status!==0){result[name]={source:'download unavailable',curl:p.status};continue;}
    try {
      const files={};
      const zip=unzipSync(new Uint8Array(p.stdout),{filter:f=>/(^|\/)(index\.js|[A-Za-z0-9_-]+\.js)$/.test(f.name) && !f.name.includes('node_modules/')});
      for(const [path,data] of Object.entries(zip))files[path.split('/').at(-1)]=Buffer.from(data).toString('utf8').replace(/\r\n/g,'\n');
      cache.set(key,files);
    }catch{result[name]={source:'archive unreadable'};continue;}
  }
  const files=cache.get(key),remoteIndex=exportsOf(files['index.js']||'');
  result[name]={source:'read',exportTextMatches:!!remoteIndex[name] && remoteIndex[name]===localIndex[name],
    helperDifferences:localFiles.filter(f=>files[f]!==readFileSync('functions/'+f,'utf8').replace(/\r\n/g,'\n'))};
  if(name==='deleteOwnAccount') {
    const deployed=files['accountDeletion.js']||'',local=readFileSync('functions/accountDeletion.js','utf8');
    result[name].deletionFeatures=Object.fromEntries(['recursiveDelete','cloudFormatAccess','playTokensByUser','accessEntitlements']
      .map(feature=>[feature,{deployed:deployed.includes(feature),candidate:local.includes(feature)}]));
  }
}
console.log(JSON.stringify(result,null,2));
