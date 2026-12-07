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
const dir = mkdtempSync(join(out,'import-qa-'));
try {
 const source = ` 
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Capacitor} from '@capacitor/core';
import ImportPanel from '/src/ImportPanel';
const check=(condition,label)=>{if(!condition)throw Error(label);};
const query=(s)=>document.querySelector(s);
const change=(v)=>flushSync(()=>{const el=query('.import-source-picker select');el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));});
const run=async()=>{
 const original=Capacitor.getPlatform;
 Capacitor.getPlatform=()=> 'android';
 const root=createRoot(document.getElementById('root'));
 let imported=0; let lastEntries=[];
 let closed=false;
 flushSync(()=>root.render(<ImportPanel existing={[]} onImport={async entries=>{imported=entries.length;lastEntries=entries;}} onClose={()=>{closed=true;}}/>));
 const selector=query('.import-source-picker select'), form=query('.import-sheet .editor-form'), header=query('.sheet-header');
 check(selector.options.length===16,'all 16 sources');
 for(const theme of ['light','dark']){
  document.documentElement.dataset.theme=theme;
  for(const name of Array.from(selector.options,o=>o.value).filter(n=>!n.startsWith('Intelligenter'))){
   form.scrollTop=0;change(name);
   const r=selector.getBoundingClientRect(), f=form.getBoundingClientRect();
   check(selector.value===name,'selection '+name);
   check(r.height>=48&&r.top>=f.top&&r.bottom<=f.bottom+1,'selector fully visible '+theme+' '+name);
   check(r.left>=0&&r.right<=innerWidth+1&&form.scrollWidth<=form.clientWidth+1,'no horizontal overflow '+name);
   check(getComputedStyle(selector).colorScheme===theme,'color scheme '+theme);
   check(!!query('.legacy-db-import')===(name==='Password Safe'),'DB visibility '+name);
   check(!!query('input[type=file]'),'CSV/XLSX picker '+name);
   form.scrollTop=form.scrollHeight;
   const a=query('.sheet-actions').getBoundingClientRect();
   check(a.bottom<=form.getBoundingClientRect().bottom+1,'actions reachable '+name);
   check(header.getBoundingClientRect().top>=0,'header stays visible');
  }
 }
 change('Password Safe');form.scrollTop=0;
 const pw=query('input[type=password]');
 check(!!pw,'Android master password input');
 flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(pw,'SYNTHETIC_TEST_ONLY');pw.dispatchEvent(new Event('input',{bubbles:true}));});
 change('Bitwarden');change('Password Safe');check(query('input[type=password]').value==='','old password cleared');
 change('Bitwarden');
 // Actual CSV parser and confirmation, with synthetic records only.
 Capacitor.getPlatform=()=> 'web';
 const dt=new DataTransfer();dt.items.add(new File(['name,username,password\\nQA example,qa-user,qa-test-password\\n'],'qa.csv',{type:'text/csv'}));
 const file=query('input[type=file]');file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));
 for(let i=0;i<100&&!query('.import-stats');i++)await new Promise(r=>setTimeout(r,20));
 check(!!query('.import-stats'),'CSV preview');
 check(!query('.import-preview').textContent.includes('qa-test-password'),'password hidden in preview');
 change('KeePass');check(!query('.import-stats'),'stale preview cleared');
 const dt2=new DataTransfer();dt2.items.add(new File(['name,username,password\\nQA example,qa-user,qa-test-password\\n'],'qa2.csv',{type:'text/csv'})); const file2=query('input[type=file]');check(!file2.disabled,'second CSV input enabled');file2.files=dt2.files;file2.dispatchEvent(new Event('change',{bubbles:true}));
 for(let i=0;i<100&&!query('.import-stats');i++)await new Promise(r=>setTimeout(r,20));
 check(!!query('.import-stats'),'second CSV preview '+(query('.error-box')?.textContent||'no error')); 
 query('.sheet-actions .primary-btn').click();
 for(let i=0;i<100&&!closed;i++)await new Promise(r=>setTimeout(r,20));
 check(imported===1&&closed,'explicit import confirmation');
 closed=false;change('Intelligenter Import (Text / PDF)');form.scrollTop=0;
 check(!!query('.smart-import'),'smart importer visible');
 check(selector.getBoundingClientRect().height>=48,'smart source fully visible');
 const wait=async(fn,label)=>{for(let i=0;i<200&&!fn();i++)await new Promise(r=>setTimeout(r,25));check(fn(),label+(query('.smart-import .error-box')?' (UI reported error)':''));};
 const upload=(name,body,type)=>{const dt=new DataTransfer();dt.items.add(new File([body],name,{type}));const file=query('.smart-import input[type=file]');file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));};
 const cards=()=>Array.from(document.querySelectorAll('.smart-import-card'));
 const click=(el)=>flushSync(()=>el.click());
 click(Array.from(document.querySelectorAll('.smart-import button')).find(b=>b.textContent.includes('Text eingeben / bearbeiten')));
 const area=query('.smart-import textarea');
 flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(area,'Name: Manual Demo\\nLogin: qa-manual\\nPasswort: qa-edit');area.dispatchEvent(new Event('input',{bubbles:true}));});
 click(Array.from(document.querySelectorAll('.smart-import button')).find(b=>b.textContent.includes('Text analysieren')));
 await wait(()=>cards().length===1,'manual text produces proposal');
 check(cards()[0].querySelector('input[type=password]').value==='qa-edit','manual text parsed');
 upload('qa.txt','Name: Service A\\nLogin: alice\\nPasswort: qa-A\\n\\nName: Service B\\nLogin: bob\\nPasswort: qa-B','text/plain');
 await wait(()=>cards().length===2,'two TXT suggestions');
 check(query('.smart-import .primary-btn').disabled,'no auto import');
 check(cards().every(c=>!c.querySelector('input[type=checkbox]').checked),'all unchecked');
 click(cards()[0].querySelector('input[type=checkbox]'));
 check(!query('.smart-import .primary-btn').disabled,'selected entry can be saved');
 click(cards()[1].querySelector('button[aria-label]'));check(cards().length===1,'delete proposal');
 // A real, in-memory synthetic PDF with an xref table and six text rows.
 const lines=['Name: PDF A','Login: alice','Passwort: qa-pdf-A','Name: PDF B','Login: bob','Passwort: qa-pdf-B'];
 const stream='BT /F1 12 Tf 40 780 Td 20 TL '+lines.map((l,i)=>(i?'T* ':'')+'('+l+') Tj').join(' ')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\\nstream\\n'+stream+'\\nendstream'];
 let pdf='%PDF-1.4\\n', offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\\n'+objects[i]+'\\nendobj\\n';}
 const xref=pdf.length;pdf+='xref\\n0 6\\n0000000000 65535 f \\n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \\n').join('')+'trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n'+xref+'\\n%%EOF\\n';
 upload('qa.pdf',pdf,'application/pdf');
 await wait(()=>cards().length===2,'real PDF parsed into two entries');
 check(cards()[0].querySelector('input[type=password]').value==='qa-pdf-A','first PDF password correct');
 check(cards()[1].querySelector('input[type=password]').value==='qa-pdf-B','second PDF password correct');
 check(cards().every(c=>!c.querySelector('input[type=checkbox]').checked),'PDF suggestions unchecked');
 const title=cards()[1].querySelector('input[type=text]');
 flushSync(()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(title,'Edited PDF B');title.dispatchEvent(new Event('input',{bubbles:true}));});
 click(cards()[1].querySelector('input[type=checkbox]'));
 click(query('.smart-import .primary-btn'));
 await wait(()=>closed,'smart import confirmation');
 check(lastEntries.length===1&&lastEntries[0].title==='Edited PDF B'&&lastEntries[0].password==='qa-pdf-B','only selected edited entry saved');
 Capacitor.getPlatform=original;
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
   console.log('IMPORT_BROWSER_QA',raw);
   const results=JSON.parse(raw);if(Object.keys(results).length!==sizes.length||Object.values(results).some(r=>r!=='PASS'))process.exitCode=1;
 }catch{process.exitCode=1;}finally{clearTimeout(timeout);child.kill();server.closeAllConnections();server.close();}
}finally{try{rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}