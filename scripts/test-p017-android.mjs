import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {bundleP017Fixture} from './p017-fixture-bundle.mjs';

// This fixture may only operate on the named, pre-existing synthetic AVD.
const project='demo-parola-p017-android',serial='emulator-5588',avd='parola-forensic-p016-v40-5cbe6446';
if(process.env.GCLOUD_PROJECT!==project || process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080' ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Isolated demo emulators required');
const sdk=process.env.ANDROID_HOME||join(process.env.LOCALAPPDATA,'Android','Sdk');
const adb=join(sdk,'platform-tools','adb.exe');
const run=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',windowsHide:true,timeout:10000,stdio:['ignore','pipe','pipe']}).trim();
const actual=run('emu','avd','name').split(/\r?\n/)[0].trim();
if(actual!==avd)throw Error('Unexpected AVD; no device changes made');
const apk=resolve('android/app/build/outputs/apk/debug/app-debug.apk');
const tools=readdirSync(join(sdk,'build-tools')).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
const aapt=join(sdk,'build-tools',tools[0],'aapt.exe');
const badging=execFileSync(aapt,['dump','badging',apk],{encoding:'utf8',windowsHide:true});
const pkg='com.shadowlessstudios.passwordmanager.p017lab';
if(!badging.includes(`package: name='${pkg}'`))throw Error('Not a P0.17 lab APK');
const ports=[5179,9099,8080,5001],existing=run('reverse','--list');
if(ports.some(p=>existing.includes('tcp:'+p)))throw Error('A required reverse port is already in use');
Object.assign(process.env,{VITE_FIREBASE_API_KEY:'synthetic',VITE_FIREBASE_AUTH_DOMAIN:project+'.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID:project,VITE_FIREBASE_APP_ID:'synthetic',VITE_P017_LOCAL_LAB:'true',VITE_P017_EMULATORS:'true'});
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const app=require('firebase-admin/app').initializeApp({projectId:project});
const auth=require('firebase-admin/auth').getAuth(app),db=require('firebase-admin/firestore').getFirestore(app);
let vite,timer,watchdog,finish;const mapped=[];let installed=false;
try {
  const bundle=await bundleP017Fixture(project);
  const user=await auth.createUser({email:'owner@example.test',password:'synthetic callable master only'});
  await db.doc('incrementalAccess/'+user.uid).set({state:'enabled',revision:1});
  const result=new Promise(r=>{finish=r;});
  const fixture={name:'p017-android-fixture',configureServer(server){server.middlewares.use((req,res,next)=>{
    if(req.method==='POST' && ['/p020-fixture-freeze','/p020-fixture-resume'].includes(req.url)){
      void db.doc('incrementalAccess/'+user.uid).update({state:req.url.endsWith('freeze')?'frozen':'enabled'}).then(()=>res.end('ok'),()=>{res.statusCode=500;res.end();});return;
    }
    if(req.url==='/p017-fixture'){res.setHeader('Content-Type','text/html');res.end(`<!doctype html><meta charset="utf-8"><div id="root"></div><script>fetch('/p017-progress?stage=page');window.addEventListener('error',()=>fetch('/p017-progress?stage=script-error'));window.addEventListener('unhandledrejection',()=>fetch('/p017-progress?stage=promise-error'));</script><script type="module" src="/p017-bundle.js"></script>`);return;}
    if(req.url==='/p017-bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle);return;}
    if(req.url?.startsWith('/p017-progress?')){const stage=new URL(req.url,'http://127.0.0.1').searchParams.get('stage');
      if(['page','script-error','promise-error','fixture','signin','local','panel','connect','change','restore','done','failed','lab-error'].includes(stage)) {
        const code=new URL(req.url,'http://127.0.0.1').searchParams.get('code');
        console.log('P017_STAGE_'+stage+(code && ['permission-denied','unavailable','failed-precondition','unauthenticated','internal','deadline-exceeded','other'].includes(code)?'_'+code:''));
      }res.end('ok');return;}
    if(req.url==='/p017-result' && req.method==='POST'){let body='';req.on('data',c=>body+=c);req.on('end',()=>{
      try{const result=JSON.parse(body);
        if(!result.ok && ['INITIALIZE','ROTATION_FIELDS','ROTATION_HEAD','ROTATION_CONTENT','ROTATION_HISTORY','ROTATION_CONNECT','ROTATION_UNWRAP','ROTATION_RESTORE','ROTATION_PARENT','OFFLINE_RESTORE','ROTATION_UI','SINGLE_SYNC','AUTO_REMAINDER','BACKUP_FILE','CONNECT_UI','CONNECT_SYNC','SYNC_RESTORE','SCENARIO_ERROR'].includes(result.reason))console.log('P017_FAILURE_'+result.reason);
        finish(result.ok===true);}catch{finish(false);}res.end('ok');});return;}
    next();
  });}};
  vite=await createServer({configFile:false,envDir:false,plugins:[fixture],optimizeDeps:{noDiscovery:true,include:[]},server:{host:'127.0.0.1',port:5179,strictPort:true,watch:null,hmr:false},logLevel:'error'});
  await vite.listen();
  for(const p of ports){run('reverse','tcp:'+p,'tcp:'+p);mapped.push(p);}
  let disconnects=0;
  watchdog=setInterval(()=>{
    try {
      if(run('emu','avd','name').split(/\r?\n/)[0].trim()!==avd)throw Error('AVD_CHANGED');
      const current=run('reverse','--list');
      for(const p of mapped)if(!current.includes('tcp:'+p)){console.log('P017_RESTORE_REVERSE_'+p);run('reverse','tcp:'+p,'tcp:'+p);}
      try{run('shell','pidof',pkg);}catch{run('shell','am','start','-n',pkg+'/com.shadowlessstudios.passwordmanager.IncrementalFixtureActivity');}
      disconnects=0;
    } catch {if(++disconnects>=6)finish(false);}
  },5000);
  run('install','-r','-t',apk);installed=true;
  // Only the separately signed synthetic lab package is reset.
  run('shell','pm','clear',pkg);
  run('shell','am','start','-n',pkg+'/com.shadowlessstudios.passwordmanager.IncrementalFixtureActivity');
  const ok=await Promise.race([result,new Promise(r=>timer=setTimeout(()=>r(false),180000))]);
  if(!ok)throw Error('P017_ANDROID_FAILED');console.log('P017_ANDROID_WEBVIEW_OK');
} finally {
  clearTimeout(timer);clearInterval(watchdog);
  if(installed)try{run('shell','am','force-stop',pkg);}catch{}
  for(const p of mapped)try{run('reverse','--remove','tcp:'+p);}catch{}
  if(vite)await vite.close();await db.terminate();await require('firebase-admin/app').deleteApp(app);
}
