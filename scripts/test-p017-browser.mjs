import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {createRequire} from 'node:module';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
const project='demo-parola-p017-browser';
if(process.env.GCLOUD_PROJECT!==project || process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080' ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Isolated demo emulators required');
Object.assign(process.env,{VITE_FIREBASE_API_KEY:'synthetic',VITE_FIREBASE_AUTH_DOMAIN:project+'.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID:project,VITE_FIREBASE_APP_ID:'synthetic',VITE_P017_LOCAL_LAB:'true',VITE_P017_EMULATORS:'true'});
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const app=require('firebase-admin/app').initializeApp({projectId:project});
const auth=require('firebase-admin/auth').getAuth(app),db=require('firebase-admin/firestore').getFirestore(app);
const dir=mkdtempSync(join(tmpdir(),'parola-p017-browser-')),children=[];
let vite,timer,finish;
try {
  const user=await auth.createUser({email:'owner@example.test',password:'synthetic callable master only'});
  await db.doc('incrementalAccess/'+user.uid).set({state:'enabled',revision:1});
  const result=new Promise(resolve=>{finish=resolve;});
  const fixture={name:'p017-browser-fixture',configureServer(server){server.middlewares.use((req,res,next)=>{
    if(req.url==='/p017-fixture') {void server.transformIndexHtml('/p017-fixture','<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="/scripts/fixtures/p017-browser.tsx"></script>')
      .then(html=>{res.setHeader('Content-Type','text/html');res.end(html);});return;}
    if(req.url==='/p017-result' && req.method==='POST'){let body='';req.on('data',c=>body+=c);req.on('end',()=>{
      try{finish(JSON.parse(body).ok===true);}catch{finish(false);}res.end('ok');});return;}
    next();
  });}};
  vite=await createServer({configFile:false,envDir:false,plugins:[react(),fixture],server:{host:'127.0.0.1',port:0,strictPort:true,watch:null},logLevel:'error'});
  await vite.listen();const port=vite.httpServer.address().port;
  const edge=process.env.P017_EDGE||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const child=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--user-data-dir='+dir,'http://127.0.0.1:'+port+'/p017-fixture'],{stdio:'ignore',windowsHide:true});
  children.push(child);child.on('error',()=>finish(false));
  const ok=await Promise.race([result,new Promise(r=>timer=setTimeout(()=>r(false),120000))]);
  if(!ok)throw Error('P017_BROWSER_FAILED');console.log('P017_BROWSER_OK');
} finally {
  clearTimeout(timer);
  for(const child of children){if(process.platform==='win32' && child.pid)spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});else child.kill();}
  if(vite)await vite.close();await db.terminate();await require('firebase-admin/app').deleteApp(app);
  if(resolve(dir).startsWith(resolve(tmpdir())+sep+'parola-p017-browser-'))try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch{}
}
