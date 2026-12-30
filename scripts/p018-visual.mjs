import react from '@vitejs/plugin-react';
import {createServer} from 'vite';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
const label=process.argv[2];
if(!['before','after'].includes(label))throw Error('Choose before or after');
const dir=mkdtempSync(join(tmpdir(),'parola-visual-'));
let vite,edge,ws;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try {
  vite=await createServer({configFile:false,plugins:[react()],envDir:false,optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
  await vite.listen();
  const port=vite.httpServer.address().port;
  edge=spawn(process.env.PAROLA_EDGE||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0',
     '--user-data-dir='+dir,'about:blank'],{stdio:'ignore',windowsHide:true});
  const fs=await import('node:fs/promises');
  let debug;
  for(let i=0;i<100;i++){try{debug=Number((await fs.readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await sleep(150);}}
  if(!debug)throw Error('Edge debugging unavailable');
  const targets=await (await fetch('http://127.0.0.1:'+debug+'/json/list')).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0;const pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(Error(m.error.message)):r(m.result);}};
  const call=(method,params={})=>new Promise((r,j)=>{const n=++id;pending.set(n,[r,j]);ws.send(JSON.stringify({id:n,method,params}));});
  const evalJs=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'Browser evaluation failed');return r.result.value;};
  const wait=async expr=>{for(let i=0;i<150;i++){try{if(await evalJs(expr))return;}catch{}await sleep(200);}throw Error('UI wait timed out');};
  await call('Page.enable');
  await call('Network.enable');
  await call('Network.setBlockedURLs',{urls:['https://*']});
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await call('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
  await wait("document.querySelector('.gate-form') !== null");
  await evalJs(`(async()=>{const c=await import('/src/crypto.ts'),s=await import('/src/storage.ts');const salt=c.newSalt(),key=await c.deriveVaultKey('Synthetic visual password only',salt);const now=Date.now();const entries=['Example Mail','Example Banking','Example Wi-Fi'].map((title,i)=>({id:crypto.randomUUID(),title,username:'demo'+i,email:'',password:'synthetic-only',description:'',categories:[],images:[],createdAt:now,updatedAt:now}));await s.createLocalVault(await c.encryptVault({version:1,entries},key,salt));})()`);
  await call('Page.reload');await sleep(1800);
  await wait("document.querySelector('.gate-form input[type=password]') !== null");
  await evalJs(`(()=>{const el=document.querySelector('.gate-form input[type=password]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Synthetic visual password only');el.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.gate-form button[type=submit]').click();})()`);
  await wait("document.querySelector('.bottom-nav') !== null");
  const out=resolve('docs/p0-18/screenshots');mkdirSync(out,{recursive:true});
  const shot=async name=>{await sleep(400);const r=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(out,label+'-'+name+'.png'),Buffer.from(r.data,'base64'));};
  await shot('vault');
  await evalJs("Array.from(document.querySelectorAll('.bottom-nav button')).find(b=>b.getAttribute('aria-label')==='Einstellungen' || b.textContent.includes('Einstellungen'))?.click()");
  await wait("document.querySelector('.settings-home,.settings-layout') !== null");
  await shot('settings');
  if(label==='after'){
    await evalJs("document.querySelector('[data-settings-page=cloud]')?.click()");
    await wait("document.querySelector('[data-settings-detail=cloud]') !== null");
    await shot('cloud');
    await evalJs("document.querySelector('.account-layout .back-filter')?.click()");
    await wait("document.querySelector('.settings-search input') !== null");
    await evalJs(`(()=>{const el=document.querySelector('.settings-search input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Fingerabdruck');el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await wait("document.querySelector('.settings-links button small') !== null");
    await evalJs("document.querySelector('.settings-links button')?.click()");
    await wait("document.querySelector('[data-settings-detail=security]') !== null");
    await evalJs("document.querySelector('.setting-info-button')?.click()");
    await wait("document.querySelector('.setting-info-text') !== null");
    await evalJs("document.querySelector('.settings-detail .back-filter')?.click()");
    await wait("document.querySelector('[data-settings-page=display]') !== null");
    await evalJs("document.querySelector('[data-settings-page=display]')?.click()");
    await wait("document.querySelector('[data-settings-detail=display]') !== null");
    await evalJs("Array.from(document.querySelectorAll('.theme-choice button')).find(b=>b.textContent.includes('Hell'))?.click()");
    await wait("document.documentElement.dataset.theme === 'light'");
    await shot('display-light');
  }
  console.log('Synthetic screenshots saved: '+label);
} finally {
  ws?.close();if(edge?.pid && process.platform==='win32')spawnSync('taskkill.exe',['/PID',String(edge.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else edge?.kill();
  if(vite)await vite.close();
  if(resolve(dir).startsWith(resolve(tmpdir())+sep+'parola-visual-'))try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch{}
}
