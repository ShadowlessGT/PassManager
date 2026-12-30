import {spawnSync} from 'node:child_process';

// Keep bearer credentials and request bodies off process command lines and logs.
export async function googleRest(url,{method='GET',headers={},body}={}) {
  const u=new URL(url);
  if(u.protocol!=='https:' || !['firebase.googleapis.com','cloudbilling.googleapis.com',
    'identitytoolkit.googleapis.com','firebaserules.googleapis.com','firestore.googleapis.com','www.googleapis.com',
    'serviceusage.googleapis.com','cloudfunctions.googleapis.com','cloudresourcemanager.googleapis.com','iam.googleapis.com',
    'monitoring.googleapis.com','billingbudgets.googleapis.com','secretmanager.googleapis.com'].includes(u.hostname))
    throw Error('Unsupported Google API endpoint');
  const config=['url = '+JSON.stringify(url),'request = '+JSON.stringify(method),'max-time = 45',
    'silent','show-error','write-out = "\\n%{http_code}"'];
  for(const [key,value] of Object.entries(headers))config.push('header = '+JSON.stringify(key+': '+value));
  if(body!==undefined) {
    config.push('header = "Content-Type: application/json"');
    config.push('data-binary = '+JSON.stringify(JSON.stringify(body)));
  }
  let response;
  for(let attempt=0;attempt<(method==='GET'?3:1);attempt++) {
    response=spawnSync('curl.exe',['--config','-'],{input:config.join('\n')+'\n',encoding:'utf8',timeout:50000,maxBuffer:16*1024*1024});
    if(response.status===0)break;
  }
  if(response.status!==0)throw Error('Google API transport failed (curl '+(response.status??response.error?.code)+')');
  const output=response.stdout;
  const split=output.lastIndexOf('\n'),status=Number(output.slice(split+1));
  let result={};try{result=JSON.parse(output.slice(0,split)||'{}');}catch{throw Error('Invalid Google API response');}
  return {status,result};
}
