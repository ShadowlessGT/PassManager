// Read-only GitHub checks. Never print credentials or webhook URLs.
import {spawnSync} from 'node:child_process';
const result=spawnSync('git',['credential','fill'],{
  input:'protocol=https\nhost=github.com\npath=ShadowlessGT/PassManager.git\n\n',
  encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}
});
const password=result.stdout?.split(/\r?\n/).find(x=>x.startsWith('password='))?.slice(9);
if(!password){console.log('GitHub API credential unavailable; external triggers unverified.');process.exit(0);}
for(const endpoint of ['actions/workflows','hooks','deployments?per_page=5']){
  try{
    const response=await fetch('https://api.github.com/repos/ShadowlessGT/PassManager/'+endpoint,{
      headers:{Authorization:'Bearer '+password,Accept:'application/vnd.github+json','User-Agent':'parola-readonly-audit'}
    });
    if(!response.ok){console.log(endpoint,'HTTP',response.status);continue;}
    const data=await response.json();
    console.log(endpoint,JSON.stringify(endpoint==='actions/workflows'?
      (data.workflows??[]).map(x=>({path:x.path,state:x.state})):
      endpoint==='hooks'?data.map(x=>({active:x.active,events:x.events})):
      data.map(x=>({environment:x.environment,created_at:x.created_at}))));
  }catch{console.log(endpoint,'unavailable');}
}
const headers={Authorization:'Bearer '+password,Accept:'application/vnd.github+json','User-Agent':'parola-readonly-audit'};
const repo='https://api.github.com/repos/ShadowlessGT/PassManager';
const metadata=await (await fetch(repo,{headers})).json();
console.log('default branch',metadata.default_branch);
for(const path of ['.github/workflows/android-debug.yml','.github/workflows/ci.yml']){
  for(const ref of ['main',metadata.default_branch].filter((v,i,a)=>a.indexOf(v)===i)){
    const r=await fetch(repo+'/contents/'+path+'?ref='+encodeURIComponent(ref),{headers});
    if(!r.ok){console.log(path,ref,'HTTP',r.status);continue;}
    const body=await r.json(),source=Buffer.from(body.content,'base64').toString('utf8');
    const {parse}=await import('yaml');
    const workflow=parse(source), triggers=workflow.on;
    const steps=Object.values(workflow.jobs??{}).flatMap(j=>j.steps??[]);
    const deploy=steps.some(s=>/deploy|publish|firebase deploy|upload.*play|capgo.*(push|upload)/i.test(JSON.stringify(s)));
    console.log(path,ref,JSON.stringify({triggers:typeof triggers==='object'?Object.keys(triggers):triggers,deployKeywords:deploy}));
  }
}
