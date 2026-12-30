// Real Firebase, isolated headless browser profiles, synthetic target only.
import {createServer} from 'vite';
import {loadEnv} from 'vite';
import {randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
if(process.argv[2]!=='--approved-synthetic-browser')throw Error('Explicit qualification flag required');
const env=loadEnv('p016-v40',process.cwd(),'VITE_'),a=identities();
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const capability=randomBytes(32).toString('hex'),dir=mkdtempSync(join(tmpdir(),'parola-p016-browser-'));
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'browser-operator');
let vite,granted=false,enabled=false,revision=0,operator,finish,timer;
const children=[];
try{
 await authAdmin('grant','operator');granted=true;
 const user=(await signInWithEmailAndPassword(getAuth(app),a.operator.email,a.operator.password)).user;
 if(user.uid!==a.operator.uid)throw Error('Wrong operator');
 operator=async(state,expectedRevision)=>(await httpsCallable(getFunctions(app,'europe-west3'),'setCloudFormatAccess')({uid:a.target.uid,state,expectedRevision})).data;
 const current=(await httpsCallable(getFunctions(app,'europe-west3'),'getCloudFormatAccess')({uid:a.target.uid})).data;
 if(!['legacy','frozen'].includes(current.state))throw Error('Unexpected synthetic grant');
 const grant=await operator('enabled',current.revision);revision=grant.revision;enabled=true;
 const result=new Promise(r=>finish=r);
 const plugin={name:'p016-production-fixture',enforce:'pre',
  transform(source,id){
   if(!id.replaceAll('\\','/').endsWith('/src/cloud.ts'))return;
   const anchor='const db = app ? getFirestore(app) : null;';
   if(!source.includes(anchor))throw Error('Cloud fixture anchor missing');
   return "import {disableNetwork,enableNetwork} from 'firebase/firestore';\n"+source.replace(anchor,anchor+
    "\nexport async function qaNetwork(online:boolean){if(online)await enableNetwork(db!);else await disableNetwork(db!);}"+
    "\nexport async function qaAuthReady(){await auth!.authStateReady();}\n");
  },
  configureServer(server){server.middlewares.use((req,res,next)=>{
   const path=new URL(req.url,'http://127.0.0.1').pathname;
   if(path==='/'){
    void server.transformIndexHtml('/', '<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="/scripts/fixtures/p016-production-browser.tsx"></script>')
     .then(html=>{res.setHeader('Content-Type','text/html');res.end(html);}).catch(()=>{res.writeHead(500);res.end();});return;
   }
   if(!['/credentials','/result','/progress'].includes(path)){next();return;}
   if(req.headers['x-qualification-capability']!==capability){res.writeHead(403);res.end();return;}
   res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
   if(path==='/credentials'&&req.method==='GET'){res.end(JSON.stringify({email:a.target.email,password:a.target.password}));return;}
   if(path==='/progress'&&req.method==='POST'){
    let body='';req.on('data',c=>{body+=c;if(body.length>1024)req.destroy();});req.on('end',()=>{
     try{const x=JSON.parse(body);console.log('Browser stage:',String(x.label).slice(0,60));}catch{}res.end('{}');
    });return;
   }
   if(path==='/result'&&req.method==='POST'){
    let body='';req.on('data',c=>{body+=c;if(body.length>4096)req.destroy();});req.on('end',()=>{
     try{const value=JSON.parse(body);res.end('{}');
      if(value.error)finish({error:String(value.error).slice(0,100)});
      else if(value.phase==='restore')finish({result:'automatic sync, offline restart and separate-profile historical restore'});
      else launch('restore');
     }catch{res.writeHead(400);res.end();}
    });return;
   }
   res.writeHead(405);res.end();
  });}
 };
 const define=Object.fromEntries(Object.entries({...env,VITE_P016_CHUNKED_CLOUD:'true',VITE_DELETE_ACCOUNT_BACKEND:'functions'})
  .filter(([k])=>k.startsWith('VITE_')).map(([k,v])=>['import.meta.env.'+k,JSON.stringify(v)]));
 vite=await createServer({configFile:false,root:process.cwd(),plugins:[plugin],define,logLevel:'silent',
  server:{host:'127.0.0.1',port:0,strictPort:false,watch:null,fs:{allow:[process.cwd()]}}});
 await vite.listen();
 const port=vite.httpServer.address().port;
 function launch(profile){
  const edge=process.env.P016_EDGE||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const url='http://127.0.0.1:'+port+'/'+(profile==='restore'?'?phase=restore':'')+'#'+capability;
  const child=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
   '--user-data-dir='+join(dir,'profile-'+profile),url],{stdio:'ignore',windowsHide:true});
  children.push(child);child.on('error',()=>finish({error:'Edge could not start'}));
 }
 launch('source');
 const outcome=await Promise.race([result,new Promise(r=>timer=setTimeout(()=>r({error:'timeout'}),900000))]);
 if(outcome.error)throw Error('Browser qualification: '+outcome.error);
 console.log('PASS real browser:',outcome.result);
}finally{
 clearTimeout(timer);
 if(enabled&&operator)try{await operator('frozen',revision);console.log('PASS browser target frozen');}catch{console.error('Browser target freeze unconfirmed');process.exitCode=1;}
 if(granted)try{await authAdmin('revoke','operator');}catch{console.error('Operator revocation unconfirmed');process.exitCode=1;}
 if(children.length)spawnSync('powershell.exe',['-NoProfile','-Command',
  'Get-CimInstance Win32_Process -Filter "Name=\'msedge.exe\'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:P016_PROFILE) } | ForEach-Object { & taskkill.exe /PID $_.ProcessId /T /F 2>$null | Out-Null }'],
  {windowsHide:true,env:{...process.env,P016_PROFILE:join(dir,'profile-')}});
 await vite?.close();await deleteApp(app);
 if(resolve(dir).startsWith(resolve(tmpdir())+sep+'parola-p016-browser-'))try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch{}
}
