// Run through test-p016-cloud-e2e.ps1. All Firebase traffic is forced to emulators.
import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {resolve,join,sep,extname} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';

if(process.env.GCLOUD_PROJECT!=='demo-parola-p016-e2e' ||
   process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8189' ||
   process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9199')
  throw Error('Use the isolated demo Auth/Firestore emulators.');
for(const name of Object.keys(process.env))if(name.startsWith('VITE_'))delete process.env[name];
const root=process.cwd(),out=resolve(root,'tools/play-release/out');
mkdirSync(out,{recursive:true});
const dir=mkdtempSync(join(out,'p016-e2e-')),dist=join(dir,'dist');
let server,timer;
const children=[];
try{
  writeFileSync(join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="/scripts/fixtures/p016-cloud-e2e.tsx"></script>');
  const emulatorPlugin={name:'p016-emulator-only',enforce:'pre',transform(source,id){
    if(!id.replaceAll('\\','/').endsWith('/src/cloud.ts'))return;
    const anchor='const db = app ? getFirestore(app) : null;';
    if(!source.includes(anchor))throw Error('Cloud emulator hook no longer matches');
    return `import {connectAuthEmulator} from 'firebase/auth';
import {connectFirestoreEmulator,disableNetwork,enableNetwork} from 'firebase/firestore';
`+source.replace(anchor,anchor+`
if(!auth || !db) throw Error('Missing emulator configuration');
connectAuthEmulator(auth,'http://127.0.0.1:9199',{disableWarnings:true});
connectFirestoreEmulator(db,'127.0.0.1',8189);
export async function qaNetwork(online:boolean){if(online)await enableNetwork(db!);else await disableNetwork(db!);}
export async function qaAuthReady(){await auth!.authStateReady();}
`);
  }};
  const config={
    VITE_FIREBASE_API_KEY:'synthetic-key',VITE_FIREBASE_AUTH_DOMAIN:'demo-parola-p016-e2e.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID:'demo-parola-p016-e2e',VITE_FIREBASE_APP_ID:'synthetic-app',
    VITE_P016_CHUNKED_CLOUD:'true',VITE_DELETE_ACCOUNT_BACKEND:'functions',VITE_APPCHECK_ENABLED:'false'
  };
  const define=Object.fromEntries(Object.entries(config).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)]));
  await build({root,configFile:false,envDir:false,base:'./',plugins:[emulatorPlugin,react()],define,logLevel:'error',
    build:{target:'es2022',outDir:dist,emptyOutDir:true,rollupOptions:{input:join(dir,'index.html')}}});
  const entry=join(dir,'index.html').slice(root.length+1).replaceAll('\\','/');
  // Separate Edge user-data directories provide independent app installations.
  server=createServer((req,res)=>{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if((path==='/synthetic-grant'||path==='/synthetic-format') && req.method==='POST'){
      let body='';req.on('data',c=>body+=c);req.on('end',async()=>{
        try{
          const uid=JSON.parse(body).uid;
          if(typeof uid!=='string'||!/^[-_a-zA-Z0-9]{20,128}$/.test(uid))throw Error();
          const format=path==='/synthetic-format';
          const r=await fetch('http://127.0.0.1:8189/v1/projects/demo-parola-p016-e2e/databases/(default)/documents/'+(format?'cloudFormatAccess/':'accessEntitlements/')+uid,{
            method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
            body:JSON.stringify({fields:format?{state:{stringValue:'enabled'},revision:{integerValue:'1'}}:
              {tier:{stringValue:'pro'},source:{stringValue:'admin_gift'},expiresAt:{nullValue:null}}})
          });
          res.writeHead(r.ok?200:500);res.end();
        }catch{res.writeHead(500);res.end();}
      });return;
    }
    if(path==='/'){
      res.writeHead(302,{location:'/'+entry});res.end();return;
    }
    if(path==='/result' && req.method==='POST'){
      let body='';req.on('data',c=>body+=c);req.on('end',()=>{
        res.end('ok');const message=JSON.parse(body);
        if(!message.error && message.phase!=='restore'){launch('restore');return;}
        finish(message);
      });return;
    }
    const file=resolve(dist,'.'+decodeURIComponent(path));
    if(!file.startsWith(dist+sep)){res.writeHead(403);res.end();return;}
    try{res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[extname(file)]||'application/octet-stream');res.end(readFileSync(file));}
    catch{res.writeHead(404);res.end();}
  });
  let finish;
  const result=new Promise(r=>finish=r);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const edge=process.env.P016_EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  function launch(profile){
    const url='http://127.0.0.1:'+server.address().port+'/'+entry+(profile==='restore'?'?phase=restore':'');
    const child=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
      '--user-data-dir='+join(dir,'profile-'+profile),url],{stdio:'ignore',windowsHide:true});
    children.push(child);
    child.on('error',()=>finish({error:'Edge could not start'}));
  }
  launch('source');
  const outcome=await Promise.race([result,new Promise(r=>timer=setTimeout(()=>r({error:'timeout'}),900000))]);
  if(outcome.error)throw Error('P016 E2E: '+outcome.error);
  console.log('P016 E2E PASS: '+outcome.result);
}finally{
  clearTimeout(timer);
  if(children.length && process.platform==='win32')spawnSync('powershell.exe',['-NoProfile','-Command',
    'Get-CimInstance Win32_Process -Filter "Name=\'msedge.exe\'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:P016_PROFILE) } | ForEach-Object { & taskkill.exe /PID $_.ProcessId /T /F 2>$null | Out-Null }'],
    {windowsHide:true,env:{...process.env,P016_PROFILE:join(dir,'profile-')}});
  else for(const child of children)child.kill();
  server?.closeAllConnections();server?.close();
  if(resolve(dir).startsWith(out+sep+'p016-e2e-'))try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch{}
}
