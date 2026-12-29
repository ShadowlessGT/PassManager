import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { resolve, extname, sep } from 'node:path';
const root = process.cwd();
const out = join(root,'tools','play-release','out');
mkdirSync(out,{recursive:true});
const dir = mkdtempSync(join(out,'account-qa-'));
try {
 const source = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import RecoveryPanel from '/src/RecoveryPanel';
import {readLocalVault,createLocalVault,writeLocalVault,saveLocalSnapshot,listLocalSnapshots,readLocalSnapshot,inspectLocalVault} from '/src/storage';
import {listStoredGenerations,replaceVaultWithVerifiedCloudCopy,readPreviousLocalVault} from '/src/storage';
import {readPendingCloud,acknowledgePendingCloud} from '/src/storage';
import {syncPendingCloud} from '/src/cloudSync';
import {maintainLocalRetention} from '/src/vaultRetention';
import {readLocalPdf} from '/src/localPdfText';
import {newVault,blankEntry} from '/src/types';
import {encryptVault,decryptVault,deriveVaultKey,newSalt} from '/src/crypto';
import {savePreferences,loadPreferences} from '/src/preferences';
import {applyLanguage} from '/src/i18n';
import {cloudUid,cloudDownload,cloudSignOut} from '/src/cloud';
import {App as NativeApp} from '@capacitor/app';
const master='Synthetic QA vault master 2026';
const email='qa-account@example.test';
const query=s=>document.querySelector(s);
const button=text=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===text);
const check=(condition,label)=>{if(!condition)throw Error(label);};
const click=el=>{check(el,'button missing');flushSync(()=>el.click());};
const set=(el,value)=>{check(el,'field missing');flushSync(()=>{Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});};
const wait=async(fn,label)=>{for(let i=0;i<400&&!fn();i++)await new Promise(r=>setTimeout(r,25));check(fn(),label+(query('.error-box')?' (UI error: '+query('.error-box').textContent+')':''));};
const phase=new URLSearchParams(location.search).get('phase')||'first';
const back=async()=>{flushSync(()=>NativeApp.qaBack());await new Promise(r=>setTimeout(r,60));};
const run=async()=>{
 const salt=newSalt(),key=await deriveVaultKey(master,salt);
 const env=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'QA recovery',password:'synthetic-secret'}]},key,salt);
 await createLocalVault(env);await saveLocalSnapshot(env,10,0);
 const changed=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'Uncommitted'}]},key,salt);
 const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(value,key){const request=put.call(this,value,key);if(key==='current')this.transaction.abort();return request;};
 let aborted=false;
 try{await writeLocalVault(changed,env);}catch{aborted=true;}finally{IDBObjectStore.prototype.put=put;}
 check(aborted,'injected transaction abort');
 check(JSON.stringify(await readLocalVault())===JSON.stringify(env),'abort preserves active vault');
 check(await inspectLocalVault()==='existing','abort preserves valid metadata');
 const mutateMeta=async corrupt=>{
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('passmanager-vault-v1');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
   try{return await new Promise((resolve,reject)=>{const tx=db.transaction('encrypted','readwrite'),store=tx.objectStore('encrypted'),r=store.get('vault-meta:active');
     r.onsuccess=()=>{if(corrupt){localStorage.setItem('qa-meta',JSON.stringify(r.result));store.put({...r.result,sha256:'corrupt'},'vault-meta:active');}
       else store.put(JSON.parse(localStorage.getItem('qa-meta')),'vault-meta:active');};
     tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});}finally{db.close();}
 };
 await mutateMeta(true);
 check(await inspectLocalVault()==='corrupt','corrupt pointer detected');
 let blocked=false;try{await writeLocalVault(changed,env);}catch{blocked=true;}
 check(blocked,'corrupt pointer blocks write');
 await mutateMeta(false);
 check(await inspectLocalVault()==='existing','metadata fixture restored');
 localStorage.setItem('qa-backup',JSON.stringify(env));
 const root=createRoot(document.getElementById('root'));flushSync(()=>root.render(<RecoveryPanel onClose={()=>{}}/>));
 click(button('Lokale Sicherungen suchen'));await wait(()=>query('select')?.options.length>=2,'snapshot and current');
 set(query('select'),'1');
 const open=async(p)=>{set(query('[aria-label="Ursprüngliches Master-Passwort"]'),p);click(button('Schreibgeschützt öffnen'));};
 await open('wrong');await wait(()=>query('[role=status]')?.textContent.includes('fehlgeschlagen'),'wrong password');
 await open(master);await wait(()=>!!button('Passwort anzeigen / verbergen'),'snapshot decrypt');
 click(button('Passwort anzeigen / verbergen'));check(document.body.textContent.includes('synthetic-secret'),'reveal');
 Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));await wait(()=>!button('Passwort anzeigen / verbergen'),'background lock');Object.defineProperty(document,'hidden',{configurable:true,value:false});
 click(button('Mit Google anmelden'));await wait(()=>!!button('Cloud-Sicherung suchen')&&!button('Cloud-Sicherung suchen').disabled,'login');
 click(button('Cloud-Sicherung suchen'));await wait(()=>Array.from(query('select').options).some(o=>o.textContent==='Cloud-Sicherung'),'cloud source');
 set(query('select'),String(query('select').options.length-1));await open(master);await wait(()=>!!button('Passwort anzeigen / verbergen'),'cloud decrypt');
 await cloudSignOut();await wait(()=>!button('Passwort anzeigen / verbergen'),'account change lock');
 click(button('Mit Google anmelden'));await wait(()=>!!button('Cloud-Sicherung suchen')&&!button('Cloud-Sicherung suchen').disabled,'relogin');
 click(button('Cloud-Sicherung suchen'));await wait(()=>Array.from(query('select').options).some(o=>o.textContent==='Cloud-Sicherung'),'cloud again');
 set(query('select'),String(query('select').options.length-1));
 const original=crypto.subtle.deriveKey.bind(crypto.subtle);let release,started=false;
 crypto.subtle.deriveKey=async(...args)=>{started=true;await new Promise(r=>release=r);return original(...args);};
 await open(master);await wait(()=>started,'derivation started');await cloudSignOut();release();
 await wait(()=>!button('Lokale Sicherungen suchen').disabled,'derivation finished');
 crypto.subtle.deriveKey=original;check(!button('Passwort anzeigen / verbergen'),'in-flight account change blocks cleartext');
 check(JSON.stringify(await readLocalVault())===JSON.stringify(env),'current unchanged');
 check(JSON.stringify(await readLocalSnapshot((await listLocalSnapshots())[0].id))===JSON.stringify(env),'snapshot unchanged');
 check(localStorage.getItem('qa-backup')===JSON.stringify(env),'cloud unchanged');
 const historical=JSON.parse(localStorage.getItem('qa-backup'));
 const temporary=await encryptVault(newVault(),key,salt);
 await replaceVaultWithVerifiedCloudCopy(temporary);
 await decryptVault(historical,key);
 await replaceVaultWithVerifiedCloudCopy(historical);
 check((await decryptVault(await readLocalVault(),key)).entries[0].title==='QA recovery','historical cloud restored');
 check((await decryptVault(await readPreviousLocalVault(),key)).entries.length===0,'previous local preserved');
 let current=env;
 for(let i=0;i<25;i++){
   const next=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'Retention '+i}]},key,salt);
   await writeLocalVault(next,current);current=next;
 }
 const before=await listStoredGenerations();
 await maintainLocalRetention(key,salt);
 const after=await listStoredGenerations();
 check(after.length<before.length && after.length>=20,'authenticated retention');
 check((await decryptVault(await readLocalVault(),key)).entries[0].title==='Retention 24','active retained');
 let active=current;
 for(let i=0;i<3;i++){
   const next=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'Offline '+i}]},key,salt);
   await writeLocalVault(next,active,{uid:'qa-offline',envelope:next,sourceNonce:next.nonce,expectedRevision:null,count:1});
   active=next;
 }
 let remote=null;const uploaded=[];
 const ports={allowed:()=>true,local:readLocalVault,download:async()=>remote,
   upload:async e=>{remote=e;uploaded.push((await decryptVault(e,key)).entries[0].title);},
   verified:()=>{},acknowledge:acknowledgePendingCloud};
 const first=await readPendingCloud('qa-offline');
 let offline=false;try{await syncPendingCloud(first,{...ports,upload:async()=>{throw Error('offline');}});}catch{offline=true;}
 check(offline && !!await readPendingCloud('qa-offline'),'offline queue retained');
 for(let i=0;i<3;i++)await syncPendingCloud(await readPendingCloud('qa-offline'),ports);
 check(!await readPendingCloud('qa-offline') && uploaded.join(',')==='Offline 0,Offline 1,Offline 2','ordered durable uploads');
 const stream='BT /F1 12 Tf 20 100 Td (Synthetic PDF import) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
   '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>'+String.fromCharCode(10)+'stream'+String.fromCharCode(10)+stream+String.fromCharCode(10)+'endstream'];
 const nl=String.fromCharCode(10);
 let pdf='%PDF-1.4'+nl;const offsets=[0];
 for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj'+nl+objects[i]+nl+'endobj'+nl;}
 const xref=pdf.length;pdf+='xref'+nl+'0 6'+nl+'0000000000 65535 f '+nl+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n '+nl).join('')+
   'trailer'+nl+'<< /Size 6 /Root 1 0 R >>'+nl+'startxref'+nl+xref+nl+'%%EOF';
 const extracted=await readLocalPdf(new File([pdf],'synthetic.pdf',{type:'application/pdf'}));
 check(extracted.text.includes('Synthetic PDF import'),'PDF text import');
 return 'PASS';
};
run().then(result=>parent.postMessage({id:phase,result},'*')).catch(e=>parent.postMessage({id:phase,result:'FAIL '+e.message},'*'));
`;
 writeFileSync(join(dir,'test.tsx'),source);
 const css=['styles.css','migrationSecurity.css','parolaFeatures.css','autofillCapture.css','ota.css','lightThemeContrast.css','vaultLayout.css'].map(p=>readFileSync(join(root,'src',p),'utf8')).join('\n');
 writeFileSync(join(dir,'test.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><div id="root"></div><script type="module" src="./test.tsx"></script>');
 const sizes=['first'];
 writeFileSync(join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><pre id="result">NOT_RUN</pre><iframe id="qa" style="border:0;width:393px;height:760px" src="test.html?phase=first"></iframe><script>const results={};addEventListener("message",e=>{if(e.data.id){results[e.data.id]=e.data.result;document.getElementById("result").textContent=JSON.stringify(results);if(false){const f=document.getElementById("qa");f.style.width="320px";f.style.height="540px";f.src="test.html?phase=reload";}else fetch("/__result",{method:"POST",body:JSON.stringify(results)})}});</script>');
 const built=join(dir,'dist');
 // Test-only adapters: no Firebase connection, no real account, no external request.
 const mocks={nativeApp:`
 const listeners=new Map();
 export const App={addListener:async(name,cb)=>{const set=listeners.get(name)||new Set();set.add(cb);listeners.set(name,set);return {remove:async()=>set.delete(cb)}},qaBack:()=>listeners.get('backButton')?.forEach(cb=>cb({canGoBack:false})),minimizeApp:async()=>{},getInfo:async()=>({version:'0.7.20',build:'37'}),getState:async()=>({isActive:true})};
 `,cloud:`
 export const cloudConfigured=true;
 const callbacks=new Set();
 const update=()=>callbacks.forEach(f=>f(cloudEmail(),cloudUid()));
 export const cloudUid=()=>localStorage.getItem('qa-session')?'qa-uid':null;
 export const cloudEmail=()=>cloudUid()?'qa-account@example.test':null;
 export const onCloudEmailChange=f=>{callbacks.add(f);queueMicrotask(()=>f(cloudEmail(),cloudUid()));return()=>callbacks.delete(f)};
 export async function cloudSignInWithGoogle(){localStorage.setItem('qa-session','1');update()}
 export const cloudSignIn=cloudSignInWithGoogle;
 export async function cloudSignOut(){localStorage.removeItem('qa-session');update()}
 export const cloudHasGoogleProvider=()=>true;
 export const cloudDeleteAccount=async()=>{throw Error('not tested')};
 export async function cloudGenerations(uid){if(uid!==cloudUid())throw Error();return []}\n export async function loadCloudGeneration(){throw Error()}\n export async function cloudDownload(uid){if(uid!==cloudUid())throw Error('wrong account');return JSON.parse(localStorage.getItem('qa-backup')||'null')}
 export async function cloudUpload(env,revision,uid){if(uid!==cloudUid())throw Error('wrong account');localStorage.setItem('qa-backup',JSON.stringify(env))}
 `,license:`
 export async function cachedLicense(){return null}
 export async function clearLicenseCache(){}
 export async function lookupLicense(){return {active:true,lifetime:true,expiresAt:null,source:'admin_gift'}}
 export async function isAdmin(){return false}
 export async function redeemGiftCode(){throw Error('not tested')}
 export async function adminCreateCodes(){throw Error('not tested')}
 `};
 const mockPlugin={name:'isolated-account-ui-fixture',enforce:'pre',resolveId(id){if(id==='@capacitor/app')return 'virtual:qa-nativeApp';for(const key of Object.keys(mocks))if(id==='./'+key||id==='/src/'+key)return 'virtual:qa-'+key;},load(id){if(id.startsWith('virtual:qa-'))return mocks[id.slice(11)];}};
 await build({configFile:false,root,base:'./',plugins:[mockPlugin,react()],logLevel:'error',build:{target:'es2022',outDir:built,emptyOutDir:true,rollupOptions:{input:{index:join(dir,'index.html'),test:join(dir,'test.html')}}}});
 const relative=dir.slice(root.length+1).replaceAll('\\','/');
 let done;
 const resultPromise=new Promise(r=>{done=r;});
 const server=createServer((req,res)=>{
   if(req.method==='POST'&&req.url==='/__result'){
     let data='';req.on('data',chunk=>{data+=chunk;});req.on('end',()=>{res.end('ok');done(data);});return;
   }
   try{
     const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
     const file=resolve(built,'.'+pathname);
     if(!file.startsWith(built+sep)){res.writeHead(403);res.end();return;}
     const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'};
     res.setHeader('content-type',types[extname(file)]||'application/octet-stream');res.end(readFileSync(file));
   }catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const edge='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
 const child=spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+join(dir,'profile'),'--window-size=1280,1024','http://127.0.0.1:'+server.address().port+'/'+relative+'/index.html'],{stdio:'ignore',windowsHide:true});
 let timeout;
 try{
   const raw=await Promise.race([resultPromise,new Promise(r=>{timeout=setTimeout(()=>r('NO_RESULT'),45000);})]);
   console.log('RECOVERY_BROWSER_QA',raw);
   const results=JSON.parse(raw);if(Object.keys(results).length!==sizes.length||Object.values(results).some(r=>r!=='PASS'))process.exitCode=1;
 }catch{process.exitCode=1;}finally{
   clearTimeout(timeout);
   if(process.platform==='win32')spawnSync('powershell.exe',['-NoProfile','-Command',
     'Get-CimInstance Win32_Process -Filter "Name=\'msedge.exe\'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:PAROLA_QA_PROFILE) } | ForEach-Object { & taskkill.exe /PID $_.ProcessId /T /F 2>$null | Out-Null }'],
     {windowsHide:true,env:{...process.env,PAROLA_QA_PROFILE:join(dir,'profile')}});
   else child.kill();
   server.closeAllConnections();server.close();
 }
}finally{try{if(resolve(dir).startsWith(resolve(out)+sep) && dir.slice(out.length+1).startsWith('account-qa-'))rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}
