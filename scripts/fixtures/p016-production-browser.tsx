// Local qualification fixture. Never included in a release build.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import App from '../../src/App';
import {applyLanguage} from '../../src/i18n';
import {loadPreferences,savePreferences} from '../../src/preferences';
import {cloudUid,cloudDownload,cloudSignIn,cloudGenerations,loadCloudGeneration,qaNetwork,qaAuthReady} from '../../src/cloud';
import {deriveVaultKey,decryptVault,encryptVault,newSalt} from '../../src/crypto';
import {readLocalVault,readPendingCloud,createLocalVault} from '../../src/storage';
import {newVault,blankEntry} from '../../src/types';

const master='Synthetic P016 browser qualification only';
const capability=location.hash.slice(1);
const phase=new URLSearchParams(location.search).get('phase');
let stage='startup';
const q=(s:string)=>document.querySelector<HTMLElement>(s);
const button=(s:string)=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.trim()===s||b.getAttribute('aria-label')===s);
const check=(v:unknown,label:string)=>{if(!v)throw Error(label);};
async function wait(fn:()=>unknown|Promise<unknown>,label:string){
 await fetch('/progress',{method:'POST',headers,body:JSON.stringify({label,phase})});
 for(let i=0;i<80;i++){if(await fn())return;await new Promise(r=>setTimeout(r,1500));}
 const cards=Array.from(document.querySelectorAll('article'));
 throw Error(label+' cards='+cards.length+' known='+['Anchor','Edited','DeleteMe'].map(t=>cards.some(c=>c.textContent?.includes(t))).join(',')+
  ' vaultNav='+!!document.querySelector('nav.bottom-nav button[aria-current="page"][aria-label="Tresor"]'));
}
function click(el:HTMLElement|null|undefined){check(el,'button missing '+stage);flushSync(()=>el!.click());}
function fill(el:HTMLElement|null,value:string){
 check(el,'input missing');flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,value);
  el!.dispatchEvent(new Event('input',{bubbles:true}));});
}
const headers={'content-type':'application/json','x-qualification-capability':capability};
async function report(result:object){await fetch('/result',{method:'POST',headers,body:JSON.stringify({phase,...result})});}
async function setup(){
 stage='setup';
 await qaAuthReady();await wait(()=>q('input[type=password]'),'master input');
 fill(q('input[type=password]'),master);
 const confirm=q('input[placeholder="Dasselbe Passwort erneut eingeben"]');if(confirm)fill(confirm,master);
 click(q('button[type=submit]'));await wait(()=>button('Konto'),'vault unlocked');
}
async function login(){
 stage='login';
 const response=await fetch('/credentials',{headers});check(response.ok,'credentials unavailable');
 const a=await response.json();
 if(cloudUid())return;
 click(button('Konto'));await wait(()=>q('input[type=email]'),'account form');
 fill(q('input[type=email]'),a.email);fill(q('input[placeholder="Passwort deines Parola-Kontos"]'),a.password);
 click(button('Anmelden'));await wait(()=>cloudUid()&&button('Abmelden'),'account login');
}
async function remote(){
 const uid=cloudUid();if(!uid)return null;
 try{const e=await cloudDownload(uid);return e?await decryptVault(e,await deriveVaultKey(master,e.salt)):null;}catch{return null;}
}
async function titles(expected:string[]){
 const v=await remote();return !!v&&JSON.stringify(v.entries.map(e=>e.title).sort())===JSON.stringify([...expected].sort());
}
async function add(title:string){
 stage='add';
 click(button('Tresor'));await wait(()=>button('Neuen Eintrag hinzufügen'),'vault');
 click(button('Neuen Eintrag hinzufügen'));await wait(()=>q('[role=dialog] input[placeholder="Passwort"]'),'add dialog');
 const d=q('[role=dialog]')!,inputs=d.querySelectorAll('input');
 fill(inputs[0] as HTMLElement,title);fill(inputs[1] as HTMLElement,'synthetic-user');
 fill(d.querySelector('input[placeholder="Passwort"]'),'synthetic-secret');
 click(Array.from(d.querySelectorAll('button')).find(b=>b.type==='submit'));await wait(()=>!q('[role=dialog]'),'save');
}
async function run(){
 savePreferences({...loadPreferences(),language:'de',idleLockMs:3600000,backgroundLockMs:3600000});applyLanguage('de');
 if(sessionStorage.getItem('stage')==='offline-restart'){
  Object.defineProperty(navigator,'onLine',{configurable:true,value:false});await qaNetwork(false);
 }
 let resumed=false,resumedTrash=false;
 if(!phase&&!sessionStorage.getItem('stage')){
  const credentials=await (await fetch('/credentials',{headers})).json();
  await cloudSignIn(credentials.email,credentials.password,false);
  const existing=await cloudDownload(cloudUid()!);
  if(existing){
   const clear=await decryptVault(existing,await deriveVaultKey(master,existing.salt));
   resumedTrash=clear.entries.some(e=>e.title==='DeleteMe'&&e.lifecycle?.state==='trashed');
   await createLocalVault(existing);resumed=true;
  }else{
  const c=document.createElement('canvas');c.width=800;c.height=800;const ctx=c.getContext('2d')!,im=ctx.createImageData(800,800);
  for(let i=0;i<im.data.length;i+=65536)crypto.getRandomValues(im.data.subarray(i,Math.min(i+65536,im.data.length)));
  for(let i=3;i<im.data.length;i+=4)im.data[i]=255;ctx.putImageData(im,0,0);
  const data={...newVault(),entries:[{...blankEntry(),title:'Anchor',images:[c.toDataURL('image/png')],notes:'Synthetic attachment '.repeat(4000)},
   {...blankEntry(),title:'Original',password:'synthetic-secret'}]};
  const salt=newSalt(),env=await encryptVault(data,await deriveVaultKey(master,salt),salt);
  check(env.ciphertext.length>900000,'large fixture');await createLocalVault(env);
  }
 }
 flushSync(()=>createRoot(document.getElementById('root')!).render(<App/>));
 await setup();await login();
 if(phase==='restore'){
  const uid=cloudUid()!,history=await cloudGenerations(uid);
  let selected='',original:unknown;
  for(const h of history){
   const e=h.envelope??await loadCloudGeneration(uid,h.id);
   const v=await decryptVault(e,await deriveVaultKey(master,e.salt));
   if(v.entries.map(x=>x.title).sort().join(',')==='Anchor,Original'){selected=h.id;original=v;break;}
  }
  check(selected,'historical generation');
  click(button('Konto'));await wait(()=>button('Cloud-Sicherungshistorie laden'),'history button');
  click(button('Cloud-Sicherungshistorie laden'));
  await wait(()=>Array.from(document.querySelectorAll('select')).some(s=>s.parentElement?.textContent?.includes('Historischer Sicherungsstand')),'history loaded');
  const select=Array.from(document.querySelectorAll('select')).find(s=>s.parentElement?.textContent?.includes('Historischer Sicherungsstand'))!;
  flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')!.set!.call(select,selected);
   select.dispatchEvent(new Event('change',{bubbles:true}));});
  await wait(()=>q('input[placeholder="Passwort der Cloud-Sicherung"]'),'restore input');
  fill(q('input[placeholder="Passwort der Cloud-Sicherung"]'),master);click(button('Prüfen und wiederherstellen'));
  await wait(()=>q('input[type=password]')&&!button('Konto'),'restore lock');
  fill(q('input[type=password]'),master);click(q('button[type=submit]'));await wait(()=>button('Konto'),'restore unlock');
  const local=await readLocalVault();check(local,'restored local');
  const clear=await decryptVault(local!,await deriveVaultKey(master,local!.salt));
  check(JSON.stringify(clear)===JSON.stringify(original),'complete historical equality');
  return 'historical browser restore verified';
 }
 if(sessionStorage.getItem('stage')==='offline-restart'){
  await wait(async()=>!!await readPendingCloud(cloudUid()!),'durable pending');
  Object.defineProperty(navigator,'onLine',{configurable:true,value:true});await qaNetwork(true);
  window.dispatchEvent(new Event('online'));
  await wait(()=>titles(['Anchor','Edited','DeleteMe','Offline','Offline2']),'automatic resumed upload');
  await wait(async()=>!await readPendingCloud(cloudUid()!),'queue acknowledged');
  sessionStorage.removeItem('stage');return 'source done';
 }
 window.confirm=()=>true;
 stage='automatic activation';
 click(button('Konto'));
 await wait(()=>Array.from(document.querySelectorAll('label')).find(l=>l.textContent?.includes('Automatische Cloud-Sicherung einschließlich'))?.querySelector('input'),'automatic setting');
 click(Array.from(document.querySelectorAll('label')).find(l=>l.textContent?.includes('Automatische Cloud-Sicherung einschließlich'))!.querySelector('input'));
 await wait(()=>Array.from(document.querySelectorAll('label')).find(l=>l.textContent?.includes('Automatische Cloud-Sicherung einschließlich'))?.querySelector('input')?.checked,'automatic consent');
 const card=(s:string)=>Array.from(document.querySelectorAll('article')).find(a=>a.textContent?.includes(s));
 if(!resumed)await wait(()=>titles(['Anchor','Original']),'automatic initial backup');
 if(!resumed){
 stage='edit';click(button('Tresor'));await wait(()=>Array.from(document.querySelectorAll('article')).find(a=>a.textContent?.includes('Original')),'original card');
 click(card('Original')?.querySelector('[aria-label="Details"]') as HTMLElement);
 await wait(()=>button('Bearbeiten'),'edit action');click(button('Bearbeiten'));await wait(()=>q('button[type=submit]'),'editor');
 fill(Array.from(document.querySelectorAll('input')).find(i=>i.value==='Original')??null,'Edited');click(q('button[type=submit]'));
 await wait(()=>titles(['Anchor','Edited']),'automatic edit');
 await add('DeleteMe');await wait(()=>titles(['Anchor','Edited','DeleteMe']),'automatic addition');
 }
 stage='trash';
 if(!resumedTrash&&resumed){
  click(q('nav.bottom-nav button[aria-label="Tresor"]'));
  await fetch('/progress',{method:'POST',headers,body:JSON.stringify({label:'vault state '+JSON.stringify({
   cards:document.querySelectorAll('article').length,nav:!!q('nav.bottom-nav button[aria-current="page"][aria-label="Tresor"]'),
   gate:!!q('input[type=password]'),modal:!!q('[role=dialog]')})})});
  await wait(()=>Array.from(document.querySelectorAll('article')).find(a=>a.textContent?.includes('DeleteMe')),'resumed card');
 }
 if(!resumedTrash){
  click(card('DeleteMe')?.querySelector('[aria-label="Details"]') as HTMLElement);
  await wait(()=>button('Papierkorb'),'trash action');click(button('Papierkorb'));
  await wait(async()=>{const v=await remote();return v?.entries.some(e=>e.title==='DeleteMe'&&e.lifecycle?.state==='trashed');},'automatic deletion');
 }
 Object.defineProperty(navigator,'onLine',{configurable:true,value:false});await qaNetwork(false);window.dispatchEvent(new Event('offline'));
 await add('Offline');await add('Offline2');
 await wait(async()=>!!await readPendingCloud(cloudUid()!),'offline queue');
 sessionStorage.setItem('stage','offline-restart');location.reload();await new Promise(()=>{});
}
run().then(result=>result&&report({result})).catch(e=>report({error:e instanceof Error?e.message:'fixture failed'}));
