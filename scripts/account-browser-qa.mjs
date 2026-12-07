import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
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
import App from '/src/App';
import {readLocalVault,writeLocalVault} from '/src/storage';
import {newVault,blankEntry} from '/src/types';
import {encryptVault,decryptVault,deriveVaultKey,newSalt} from '/src/crypto';
import {savePreferences,loadPreferences} from '/src/preferences';
import {applyLanguage} from '/src/i18n';
import {cloudUid,cloudDownload} from '/src/cloud';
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
 applyLanguage('de');
 const existing=await readLocalVault();
 if(!existing){
   const salt=newSalt(),key=await deriveVaultKey(master,salt);
   const v={...newVault(),entries:[{...blankEntry(),title:'QA login',password:'synthetic-secret',categories:['QA'],notes:'QA note',images:['data:image/png;base64,'+'A'.repeat(1_100_000)]}],categories:[{id:'qa-category',name:'QA',color:'#123456',icon:'folder'}]};
   await writeLocalVault(await encryptVault(v,key,salt));
   savePreferences({...loadPreferences(),language:'de',appearance:'light',categoryColumns:3,mode:'simple'});
 }
 const root=createRoot(document.getElementById('root'));
 flushSync(()=>root.render(<App/>));
 await wait(()=>!!query('.gate-form input[type=password]'),'vault gate');
 set(query('.gate-form input[type=password]'),master);
 click(query('.gate-form button[type=submit]'));
 await wait(()=>!!query('nav[aria-label="Hauptnavigation"]'),'unlock');
 click(query('nav button[aria-label="Konto"]'));
 await wait(()=>!!query('.account-layout'),'account tab');
 await wait(()=>!!button('Mit Google anmelden')||!!query('.account-profile'),'auth state hydrated');
 check(query('.account-layout').scrollWidth<=query('.account-layout').clientWidth+2,'account fits viewport');
 check(query('.bottom-nav').scrollWidth<=query('.bottom-nav').clientWidth+2,'navigation fits viewport');
 check(query('.bottom-nav').querySelectorAll('button').length===4,'four simple navigation destinations');
 if(phase==='first'){
   check(document.querySelectorAll('.account-layout input[type=email]').length===1,'exactly one email login');
   check(!!button('Mit Google anmelden'),'Google button visible');
   click(button('Mit Google anmelden'));
 }
 await wait(()=>!!query('.account-profile')&&query('.account-profile').textContent.includes(email),'authenticated account');
 await wait(()=>query('.account-profile')?.textContent.includes('Parola Ultra aktiv'),'same verified Ultra grant');
 check(!query('.account-layout input[type=email]'),'login removed when signed in');
 const sel=query('.account-layout select');
 for(const target of ['local','drive','onedrive']){
   set(sel,target);
   check(query('.account-layout select:nth-of-type(2)')||document.querySelectorAll('.account-layout select').length===2,'file format selector');
   check(!!button('Speicherort auswählen'),'SAF file action');
 }
 set(sel,'cloud');
 check(query('.account-backup-info').textContent.includes('ohne Bilder'),'visible exclusion notice');
 if(phase==='first'){
   click(button('Jetzt sichern'));
   await wait(()=>document.body.textContent.includes('Deine verschlüsselte Sicherung wurde gespeichert.'),'successful cloud write');
   const uid=cloudUid(),env=await cloudDownload(uid);
   check(!!env&&env.ciphertext.length<900000,'stored below cloud limit');
   const remote=await decryptVault(env,await deriveVaultKey(master,env.salt));
   check(remote.entries[0].images.length===0&&remote.entries[0].password==='synthetic-secret','image-free encrypted data');
   check(remote.backupSettings.categoryColumns===3&&remote.categories[0].name==='QA','settings/categories saved');
   check((await decryptVault(await readLocalVault(),await deriveVaultKey(master,(await readLocalVault()).salt))).entries[0].images.length===1,'local image retained');
   click(query('nav button[aria-label="Einstellungen"]'));
   check(!query('.cloud-login input[type=email]')&&!button('Mit Google anmelden'),'settings has no duplicate login');
   click(query('nav button[aria-label="Konto"]'));
   check(query('.account-profile').textContent.includes(email),'same session after nav');
   await back();check(!!query('.vault-landing'),'system back from account to vault');
   check(!!query('.simple-destinations'),'simple favorites and stats visible');
   click(query('.entry-actions .favorite-toggle'));
   await wait(()=>query('.entry-actions .favorite-toggle')?.getAttribute('aria-pressed')==='true','favorite saved');
   click(Array.from(document.querySelectorAll('.simple-destinations button'))[0]);
   check(!!query('.entry-open'),'favorite entry visible in simple mode');
   click(query('.entry-open'));await wait(()=>!!query('dialog.detail-overlay[open]'),'details opened');
   click(query('.detail-avatar-image'));await wait(()=>!!query('dialog.image-viewer-modal[open]'),'nested image opened');
   await back();check(!query('dialog.image-viewer-modal')&&!!query('dialog.detail-overlay[open]'),'back closes image only');
   await back();check(!query('dialog.detail-overlay')&&!!query('.entry-open'),'back closes details only');
   await back();check(!!query('.vault-landing'),'back returns to vault');
   click(Array.from(document.querySelectorAll('.simple-destinations button'))[1]);
   check(!!query('.insights-simple')&&!!button('Statistik'),'simple statistics accessible');
   await back();check(!!query('.vault-landing'),'back from statistics');
   click(query('button[aria-label="Neuen Eintrag hinzufügen"]'));
   check(!!button('Weitere Angaben'),'advanced entry available in simple mode');
   await back();check(!query('.quick-sheet'),'back closes quick add');
   click(query('nav button[aria-label="Kategorien"]'));click(query('.category-view-btn'));
   check(!!query('.back-filter'),'category filter active');await back();check(!!query('.category-manager'),'back clears category filter');
   click(button('Kategorie erstellen'));check(!!query('.category-edit-sheet'),'category editor');await back();check(!query('.category-edit-sheet'),'back closes category editor');
   await back();check(!!query('.vault-landing'),'back to vault');
   click(query('nav button[aria-label="Einstellungen"]'));click(Array.from(document.querySelectorAll('.mode-choice button'))[1]);
   check(!!query('.expert-ui')&&query('.bottom-nav').querySelectorAll('button').length===6,'expert direct navigation');
   click(query('nav button[aria-label="Favoriten"]'));check(!!query('.entry-open'),'same favorite in expert');
   click(query('nav button[aria-label="Einstellungen"]'));click(Array.from(document.querySelectorAll('.mode-choice button'))[0]);
   check(!!query('.simple-ui'),'switch back to simple');
 }else{
   check(cloudUid(),'simulated session survived document reload');
   click(button('Sicherung laden'));
   await wait(()=>!!query('.cloud-restore-sheet'),'cloud restore dialog');
   set(query('.cloud-restore-sheet input[type=password]'),master);
   click(query('.cloud-restore-sheet button[type=submit]'));
   await wait(()=>!!query('.gate-form'),'restore relocks vault');
   const restored=await readLocalVault(),plain=await decryptVault(restored,await deriveVaultKey(master,restored.salt));
   check(plain.entries[0].images.length===1,'restored existing local images');
   check(plain.backupSettings.categoryColumns===3,'restored portable settings');
   set(query('.gate-form input[type=password]'),master);click(query('.gate-form button[type=submit]'));
   await wait(()=>!!query('nav button[aria-label="Konto"]'),'unlock again');
   click(query('nav button[aria-label="Konto"]'));
   await wait(()=>query('.account-profile')?.textContent.includes('Parola Ultra aktiv'),'Ultra retained after lock and restore');
   click(button('Abmelden'));await wait(()=>!!button('Mit Google anmelden'),'explicit logout only');
 }
 return 'PASS';
};
run().then(result=>parent.postMessage({id:phase,result},'*')).catch(e=>parent.postMessage({id:phase,result:'FAIL '+e.message},'*'));
`;
 writeFileSync(join(dir,'test.tsx'),source);
 const css=['styles.css','migrationSecurity.css','parolaFeatures.css','autofillCapture.css','ota.css','lightThemeContrast.css','vaultLayout.css'].map(p=>readFileSync(join(root,'src',p),'utf8')).join('\n');
 writeFileSync(join(dir,'test.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><div id="root"></div><script type="module" src="./test.tsx"></script>');
 const sizes=['first','reload'];
 writeFileSync(join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><pre id="result">NOT_RUN</pre><iframe id="qa" style="border:0;width:393px;height:760px" src="test.html?phase=first"></iframe><script>const results={};addEventListener("message",e=>{if(e.data.id){results[e.data.id]=e.data.result;document.getElementById("result").textContent=JSON.stringify(results);if(e.data.id==="first"&&e.data.result==="PASS"){const f=document.getElementById("qa");f.style.width="320px";f.style.height="540px";f.src="test.html?phase=reload";}else fetch("/__result",{method:"POST",body:JSON.stringify(results)})}});</script>');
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
 export async function cloudDownload(uid){if(uid!==cloudUid())throw Error('wrong account');return JSON.parse(localStorage.getItem('qa-backup')||'null')}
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
   console.log('ACCOUNT_BROWSER_QA',raw);
   const results=JSON.parse(raw);if(Object.keys(results).length!==sizes.length||Object.values(results).some(r=>r!=='PASS'))process.exitCode=1;
 }catch{process.exitCode=1;}finally{clearTimeout(timeout);child.kill();server.closeAllConnections();server.close();}
}finally{try{rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}