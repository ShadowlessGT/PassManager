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
const dir = mkdtempSync(join(out,'network-qa-'));
try {
 const source = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import NetworkPanel from '/src/NetworkPanel';
import {makeNetworkEntry,emptyNetwork,wifiQrPayload,networkDraft} from '/src/networkEntries';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
const check=(condition,label)=>{if(!condition)throw Error(label);};
const query=(s)=>document.querySelector(s);
const button=(text)=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes(text));
const click=(el)=>{check(el,'button available');flushSync(()=>el.click());};
const input=(label)=>Array.from(document.querySelectorAll('label')).find(x=>x.textContent.startsWith(label))?.querySelector('input,select');
const set=(el,value)=>{check(el,'input available');flushSync(()=>{Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});};
const wait=async(fn,label)=>{for(let i=0;i<200&&!fn();i++)await new Promise(r=>setTimeout(r,25));check(fn(),label+(query('.error-box')?' (UI error)':''));};
const run=async()=>{
 const root=createRoot(document.getElementById('root'));
 let saved=[],closed=false;
 const render=(initial,entries=[])=>flushSync(()=>root.render(<NetworkPanel key={initial?.id||'new'} entries={entries} initial={initial} autoDetect={false} onAutoDetectChange={()=>{}} onClose={()=>{closed=true;}} onSave={async e=>{saved.push(e);}}/>));
 render(undefined);
 check(query('dialog').open,'modal opened');
 const sheet=query('.network-sheet'),form=query('.network-form');
 for(const theme of ['light','dark']){
  document.documentElement.dataset.theme=theme;
  check(sheet.getBoundingClientRect().width<=innerWidth+1,'sheet width');
  check(form.scrollWidth<=form.clientWidth+1,'no horizontal overflow '+theme);
 }
 click(button('WLAN hinzufügen'));
 set(input('SSID'),'QA network');
 set(input('Sicherheit'),'WPA');
 set(input('WLAN-Passwort'),'synthetic-qr-secret');
 check(input('WLAN-Passwort').type==='password','secret hidden');
 set(input('Router / IP'),'192.168.0.1');
 check(!query('.network-qr'),'QR initially hidden');
 click(button('WLAN-QR-Code anzeigen'));
 await wait(()=>!!query('.network-qr img'),'QR generated');
 const qr=query('.network-qr img'); await qr.decode();
 const canvas=document.createElement('canvas');canvas.width=qr.naturalWidth;canvas.height=qr.naturalHeight;
 const ctx=canvas.getContext('2d');ctx.drawImage(qr,0,0);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
 check(jsQR(pixels.data,pixels.width,pixels.height)?.data===wifiQrPayload({...emptyNetwork(),name:'QA network',ssid:'QA network',security:'WPA',password:'synthetic-qr-secret'}),'QR encodes exact credentials');
 click(button('QR-Code verbergen'));check(!query('.network-qr'),'QR hidden');
 check(saved.length===0,'not saved automatically');
 form.scrollTop=form.scrollHeight;check(button('Sicher speichern').getBoundingClientRect().bottom<=form.getBoundingClientRect().bottom+2,'save accessible');
 click(button('Sicher speichern'));await wait(()=>closed,'manual save');
 check(saved.length===1&&saved[0].categories.includes('WLAN')&&saved[0].password==='synthetic-qr-secret','manual network mapped');
 const existing=saved[0];
 flushSync(()=>root.render(null));closed=false;render(undefined,[existing]);
 check(button('QA network'),'saved entry visible');
 const dataUrl=await QRCode.toDataURL('WIFI:T:WPA;S:QA imported;P:synthetic-import;;',{width:320,margin:4});
 const blob=await (await fetch(dataUrl)).blob();
 const dt=new DataTransfer();dt.items.add(new File([blob],'qa.png',{type:'image/png'}));
 const file=query('input[type=file]');file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));
 await wait(()=>input('SSID')?.value==='QA imported','real QR image imported');
 check(input('WLAN-Passwort').value==='synthetic-import','QR password mapped');
 check(saved.length===1,'QR not auto saved');
 click(button('Sicher speichern'));await wait(()=>closed,'QR save');
 check(saved.length===2&&networkDraft(saved[1]).ssid==='QA imported','QR save selected');
 flushSync(()=>root.render(null));closed=false;render(undefined,saved);
 click(button('LAN / Netzwerk hinzufügen'));
 set(input('Name'),'QA NAS');
 set(input('Benutzername'),'qa-user');set(input('Passwort'),'synthetic-lan');set(input('Router / IP'),'192.168.0.2');
 click(button('Sicher speichern'));await wait(()=>closed,'LAN save');
 check(saved.length===3&&networkDraft(saved[2]).kind==='lan'&&saved[2].categories.includes('LAN'),'LAN mapped');
 return 'PASS';
};
run().then(result=>parent.postMessage({id:location.search,result},'*')).catch(e=>parent.postMessage({id:location.search,result:'FAIL '+e.message},'*'));
`;
 writeFileSync(join(dir,'test.tsx'),source);
 const css=['styles.css','migrationSecurity.css','parolaFeatures.css','autofillCapture.css','ota.css','lightThemeContrast.css','vaultLayout.css'].map(p=>readFileSync(join(root,'src',p),'utf8')).join('\n');
 writeFileSync(join(dir,'test.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><div id="root"></div><script type="module" src="./test.tsx"></script>');
 const sizes=[[320,540],[393,760],[412,915],[768,1024],[412,340]];
 const frames=sizes.map(([w,h])=>'<iframe style="border:0;width:'+w+'px;height:'+h+'px" src="test.html?'+w+'x'+h+'"></iframe>').join('');
 writeFileSync(join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><pre id="result">NOT_RUN</pre><script>const results={};addEventListener("message",e=>{if(e.data.id){results[e.data.id]=e.data.result;document.getElementById("result").textContent=JSON.stringify(results);if(Object.keys(results).length===5)fetch("/__result",{method:"POST",body:JSON.stringify(results)})}});</script>'+frames);
 const built=join(dir,'dist');
 await build({configFile:false,root,base:'./',plugins:[react()],logLevel:'error',build:{target:'es2022',outDir:built,emptyOutDir:true,rollupOptions:{input:{index:join(dir,'index.html'),test:join(dir,'test.html')}}}});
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
   console.log('NETWORK_BROWSER_QA',raw);
   const results=JSON.parse(raw);if(Object.keys(results).length!==sizes.length||Object.values(results).some(r=>r!=='PASS'))process.exitCode=1;
 }catch{process.exitCode=1;}finally{clearTimeout(timeout);child.kill();server.closeAllConnections();server.close();}
}finally{try{rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}