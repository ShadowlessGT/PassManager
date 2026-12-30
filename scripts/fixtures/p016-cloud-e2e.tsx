// Isolated browser fixture. Never imported by the application build.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import App from '../../src/App';
import {applyLanguage} from '../../src/i18n';
import {loadPreferences,savePreferences} from '../../src/preferences';
import {cloudUid,cloudDownload,cloudGenerations,loadCloudGeneration,cloudAccountFormat,qaNetwork,qaAuthReady} from '../../src/cloud';
import {deriveVaultKey,decryptVault,encryptVault,newSalt} from '../../src/crypto';
import {readLocalVault,readPendingCloud,createLocalVault} from '../../src/storage';
import {newVault,blankEntry,type VaultData} from '../../src/types';

const master='Synthetic P016 master 2026';
const accountPassword='Synthetic P016 account 2026';
const email='p016-e2e@example.test';
const phase=new URLSearchParams(location.search).get('phase');
const q=(s:string)=>document.querySelector<HTMLElement>(s);
const button=(s:string)=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.trim()===s || b.getAttribute('aria-label')===s);
const check=(v:unknown,label:string)=>{if(!v)throw new Error(label);};
const pause=()=>new Promise(r=>setTimeout(r,100));
async function wait(fn:()=>unknown|Promise<unknown>,label:string) {
  for(let i=0;i<1800;i++){if(await fn())return;await pause();}
  throw new Error(label);
}
function click(b:HTMLElement|null|undefined){check(b,'button missing');flushSync(()=>b!.click());}
function fill(el:HTMLElement|null,value:string){
  check(el,'input missing');
  flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,value);el!.dispatchEvent(new Event('input',{bubbles:true}));});
}
async function setup(){
  await qaAuthReady();
  await wait(()=>q('input[type=password]'),'master input');
  fill(q('input[type=password]'),master);
  const confirm=q('input[placeholder="Dasselbe Passwort erneut eingeben"]');
  if(confirm)fill(confirm,master);
  click(q('button[type=submit]'));
  await wait(()=>{
    if(q('[role=alert]'))throw Error('vault gate rejected');
    return button('Konto');
  },'vault opened');
}
async function login(create:boolean){
  click(button('Konto'));
  await wait(()=>q('input[type=email]'),'account form');
  fill(q('input[type=email]'),email);
  fill(q('input[placeholder="Passwort deines Parola-Kontos"]'),accountPassword);
  click(button(create?'Konto erstellen':'Anmelden'));
  await wait(()=>cloudUid() && button('Abmelden'),'authenticated');
  click(button('Cloud und Synchronisierung'));
  await wait(()=>button('Jetzt sichern') || button('Cloud-Sicherungshistorie laden'),'cloud settings');
}
async function add(title:string){
  click(button('Tresor'));
  await wait(()=>button('Neuen Eintrag hinzufügen'),'vault navigation');
  click(button('Neuen Eintrag hinzufügen'));
  await wait(()=>q('[role=dialog] input[placeholder="Passwort"]'),'quick add');
  const dialog=q('[role=dialog]')!;
  const inputs=dialog.querySelectorAll('input');
  fill(inputs[0] as HTMLElement,title);fill(inputs[1] as HTMLElement,'synthetic-user');
  fill(dialog.querySelector('input[placeholder="Passwort"]'),'synthetic-secret');
  click(Array.from(dialog.querySelectorAll('button')).find(b=>b.type==='submit'));
  await wait(()=>!q('[role=dialog]'),'save entry');
}
async function remoteTitles(expected:string[]){
  const uid=cloudUid();if(!uid)return false;
  try {
    const env=await cloudDownload(uid);if(!env)return false;
    const data=await decryptVault(env,await deriveVaultKey(master,env.salt));
    const local=await readLocalVault();if(!local)return false;
    const clear=await decryptVault(local,await deriveVaultKey(master,local.salt));
    return JSON.stringify(data.entries)===JSON.stringify(clear.entries) &&
      JSON.stringify(data.entries.map(e=>e.title).sort())===JSON.stringify([...expected].sort());
  }catch{return false;}
}
async function seedLargeVault(){
  const canvas=document.createElement('canvas');canvas.width=800;canvas.height=800;
  const ctx=canvas.getContext('2d')!,image=ctx.createImageData(800,800);
  for(let i=0;i<image.data.length;i+=65536)crypto.getRandomValues(image.data.subarray(i,Math.min(i+65536,image.data.length)));
  for(let i=3;i<image.data.length;i+=4)image.data[i]=255;
  ctx.putImageData(image,0,0);
  const vault:VaultData={...newVault(),entries:[
    {...blankEntry(),title:'Anchor',images:[canvas.toDataURL('image/png')],notes:'Synthetic attachment '.repeat(4000)},
    {...blankEntry(),title:'Original',password:'synthetic-secret'}
  ]};
  const salt=newSalt(),key=await deriveVaultKey(master,salt);
  const envelope=await encryptVault(vault,key,salt);
  check(envelope.ciphertext.length>900000,'fixture exceeds legacy limit');
  await createLocalVault(envelope);
}
async function clearGeneration(h:Awaited<ReturnType<typeof cloudGenerations>>[number]){
  if(h.envelope)return h.envelope;
  check(h.id.startsWith('chunk:'),'chunk history identifier');
  return loadCloudGeneration(cloudUid()!,h.id);
}
function difference(a:unknown,b:unknown,path='vault'):string|null {
  if(a===b)return null;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return path;
  const left=a as Record<string,unknown>,right=b as Record<string,unknown>;
  for(const key of new Set([...Object.keys(left),...Object.keys(right)])){
    const diff=difference(left[key],right[key],path+'.'+key);if(diff)return diff;
  }
  return null;
}
async function run(){
  savePreferences({...loadPreferences(),language:'de'});
  applyLanguage('de');
  if(sessionStorage.getItem('p016-stage')==='offline-restart'){
    Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
    await qaNetwork(false);
  }
  if(!phase && !sessionStorage.getItem('p016-stage'))await seedLargeVault();
  flushSync(()=>createRoot(document.getElementById('root')!).render(<App/>));
  if(phase==='restore'){
    await setup();await login(false);
    click(button('Cloud-Sicherungshistorie laden'));
    await wait(()=>q('select') && Array.from(document.querySelectorAll('select')).some(s=>s.parentElement?.textContent?.includes('Historischer Sicherungsstand')),'history loaded');
    const uid=cloudUid()!;
    const history=await cloudGenerations(uid);
    let id='';
    for(const h of history){
      const envelope=await clearGeneration(h);
      const clear=await decryptVault(envelope,await deriveVaultKey(master,envelope.salt));
      if(clear.entries.map(e=>e.title).sort().join(',')==='Anchor,Original')id=h.id;
    }
    check(id,'historical generation present');
    const select=Array.from(document.querySelectorAll('select')).find(s=>s.parentElement?.textContent?.includes('Historischer Sicherungsstand'))!;
    flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')!.set!.call(select,id);select.dispatchEvent(new Event('change',{bubbles:true}));});
    await wait(()=>q('input[placeholder="Passwort der Cloud-Sicherung"]'),'restore dialog');
    fill(q('input[placeholder="Passwort der Cloud-Sicherung"]'),master);
    click(button('Prüfen und wiederherstellen'));
    await wait(()=>q('input[placeholder="Dasselbe Passwort erneut eingeben"]')===null && q('input[type=password]') && !button('Konto'),'restored lock screen');
    fill(q('input[type=password]'),master);click(q('button[type=submit]'));
    await wait(()=>button('Konto'),'restored unlock');
    // Compare the full decrypted vault, including entry fields, with the selected generation.
    const local=await readLocalVault();check(local,'restored local vault');
    const restored=await decryptVault(local!,await deriveVaultKey(master,local!.salt));
    const selected=await clearGeneration(history.find(h=>h.id===id)!);
    const original=await decryptVault(selected,await deriveVaultKey(master,selected.salt));
    const diff=difference(restored,original);
    check(!diff,'full historical payload equality '+(diff||''));
    return 'historical restore and complete payload verified';
  }
  if(sessionStorage.getItem('p016-stage')==='offline-restart'){
    await setup();
    await wait(()=>cloudUid(),'persisted authentication');
    const uid=cloudUid()!;
    await wait(async()=>!!await readPendingCloud(uid),'durable offline queue');
    Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
    await qaNetwork(true);
    window.dispatchEvent(new Event('online'));
    await wait(()=>remoteTitles(['Anchor','Edited','DeleteMe','Offline','Offline2']),'automatic upload after offline restart');
    await wait(async()=>!await readPendingCloud(uid),'queue acknowledged');
    sessionStorage.removeItem('p016-stage');
    return 'automatic online recovery verified';
  }
  await setup();await login(true);
  check(await cloudAccountFormat(cloudUid()!)==='legacy','default legacy format');
  const format=await fetch('/synthetic-format',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uid:cloudUid()})});
  check(format.ok && await cloudAccountFormat(cloudUid()!)==='chunked','authorized format');
  let consentPrompts=0;
  window.confirm=()=>{consentPrompts++;return false;};
  click(button('Jetzt sichern'));
  await wait(()=>consentPrompts===1,'explicit compatibility consent');
  check(!await cloudDownload(cloudUid()!),'cancelled migration must not upload');
  window.confirm=()=>{consentPrompts++;return true;};
  await wait(()=>button('Jetzt sichern') && !button('Jetzt sichern')?.hasAttribute('disabled'),'upload available');
  click(button('Jetzt sichern'));
  await wait(()=>remoteTitles(['Anchor','Original']),'manual segmented backup');
  check(consentPrompts===2,'confirmed compatibility once');
  click(q('input[type=checkbox]') && Array.from(document.querySelectorAll('label')).find(l=>l.textContent?.includes('Automatische Cloud-Sicherung einschließlich'))?.querySelector('input'));
  await wait(()=>remoteTitles(['Anchor','Original']),'initial automatic backup');
  click(button('Tresor'));
  await wait(()=>Array.from(document.querySelectorAll('article')).find(a=>a.textContent?.includes('Original')),'original card');
  const card=(title:string)=>Array.from(document.querySelectorAll('article')).find(a=>a.textContent?.includes(title));
  click(card('Original')?.querySelector('[aria-label="Details"]'));
  await wait(()=>button('Bearbeiten'),'details');
  click(button('Bearbeiten'));
  await wait(()=>q('button[type=submit]'),'editor');
  const title=Array.from(document.querySelectorAll('input')).find(i=>i.value==='Original');
  fill(title??null,'Edited');click(q('button[type=submit]'));
  await wait(()=>remoteTitles(['Anchor','Edited']),'automatic edit backup');
  const grant=await fetch('/synthetic-grant',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uid:cloudUid()})});
  check(grant.ok,'synthetic Ultra grant');
  window.dispatchEvent(new Event('parola-license-changed'));
  click(card('Edited')?.querySelector('[aria-label="Details"]'));
  await wait(()=>button('Bearbeiten'),'image edit details');
  click(button('Bearbeiten'));
  await wait(()=>q('[aria-label="Bild hinzufügen"]'),'authorized image editor');
  const imageInput=q('input[type=file][accept*="image"]') as HTMLInputElement;
  const imageBytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aX8AAAAASUVORK5CYII='),c=>c.charCodeAt(0));
  const files=new DataTransfer();files.items.add(new File([imageBytes],'synthetic.png',{type:'image/png'}));
  flushSync(()=>{imageInput.files=files.files;imageInput.dispatchEvent(new Event('change',{bubbles:true}));});
  await wait(()=>q('img[alt="Gespeichertes Bild 1"]'),'image added to draft');
  click(q('button[type=submit]'));
  await wait(async()=>{
    const env=await cloudDownload(cloudUid()!);if(!env)return false;
    const clear=await decryptVault(env,await deriveVaultKey(master,env.salt));
    return clear.entries.find(e=>e.title==='Edited')?.images.length===1;
  },'automatic image backup');
  await add('DeleteMe');
  await wait(()=>remoteTitles(['Anchor','Edited','DeleteMe']),'automatic add backup');
  click(card('DeleteMe')?.querySelector('[aria-label="Details"]'));
  await wait(()=>button('Papierkorb'),'delete action');
  window.confirm=()=>true;click(button('Papierkorb'));
  await wait(async()=>{
    const uid=cloudUid();if(!uid)return false;
    const env=await cloudDownload(uid);if(!env)return false;
    const clear=await decryptVault(env,await deriveVaultKey(master,env.salt));
    return clear.entries.some(e=>e.title==='DeleteMe' && e.lifecycle?.state==='trashed');
  },'automatic deletion backup');
  Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
  await qaNetwork(false);window.dispatchEvent(new Event('offline'));
  await add('Offline');
  await add('Offline2');
  await wait(async()=>!!await readPendingCloud(cloudUid()!),'offline change queued');
  sessionStorage.setItem('p016-stage','offline-restart');
  location.reload();
  await new Promise(()=>{});
}
// Separate stages keep the reload boundary real without retaining a master key.
async function report(value:object){
  await fetch('/result',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({phase,...value})});
}
run().then(result=>{if(result)return report({result});})
  .catch(e=>report({error:[e instanceof Error?e.message:'fixture failed',
    phase||sessionStorage.getItem('p016-stage')||'source',
    q('[role=alert]')?.textContent||''].filter(Boolean).join(' / ')}));
