import { buildSync } from 'esbuild';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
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
import ImportPanel from './src/ImportPanel';
const check=(condition,label)=>{if(!condition)throw Error(label);};
const query=(s)=>document.querySelector(s);
const change=(v)=>flushSync(()=>{const el=query('.import-source-picker select');el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));});
const run=async()=>{
 const original=Capacitor.getPlatform;
 Capacitor.getPlatform=()=> 'android';
 const root=createRoot(document.getElementById('root'));
 let imported=0;
 let closed=false;
 flushSync(()=>root.render(<ImportPanel existing={[]} onImport={async entries=>{imported=entries.length;}} onClose={()=>{closed=true;}}/>));
 const selector=query('.import-source-picker select'), form=query('.import-sheet .editor-form'), header=query('.sheet-header');
 check(selector.options.length===15,'all 15 sources');
 for(const theme of ['light','dark']){
  document.documentElement.dataset.theme=theme;
  for(const name of Array.from(selector.options,o=>o.value)){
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
 Capacitor.getPlatform=original;
 return 'PASS';
};
run().then(result=>parent.postMessage({id:location.search,result},'*')).catch(e=>parent.postMessage({id:location.search,result:'FAIL '+e.message},'*'));
`;
 const bundle=buildSync({stdin:{contents:source,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
 writeFileSync(join(dir,'test.js'),bundle.outputFiles[0].text);
 const css=['styles.css','migrationSecurity.css','parolaFeatures.css','autofillCapture.css','ota.css','lightThemeContrast.css','vaultLayout.css'].map(p=>readFileSync(join(root,'src',p),'utf8')).join('\n');
 writeFileSync(join(dir,'test.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><div id="root"></div><script src="test.js"></script>');
 const sizes=[[320,540],[393,760],[412,915],[768,1024],[412,340]];
 const frames=sizes.map(([w,h])=>'<iframe style="border:0;width:'+w+'px;height:'+h+'px" src="test.html?'+w+'x'+h+'"></iframe>').join('');
 writeFileSync(join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><pre id="result">NOT_RUN</pre><script>const results={};addEventListener("message",e=>{if(e.data.id){results[e.data.id]=e.data.result;document.getElementById("result").textContent=JSON.stringify(results)}});</script>'+frames);
 const edge='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
 const run=spawnSync(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+join(dir,'profile'),'--window-size=1280,1024','--virtual-time-budget=30000','--dump-dom',pathToFileURL(join(dir,'index.html')).href],{encoding:'utf8',timeout:45000,windowsHide:true,maxBuffer:8*1024*1024});
 const raw=run.stdout?.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];
 console.log('IMPORT_BROWSER_QA',raw||'NO_RESULT');
 try{const results=JSON.parse(raw);if(Object.keys(results).length!==sizes.length||Object.values(results).some(r=>r!=='PASS'))process.exitCode=1;}catch{process.exitCode=1;}
}finally{try{rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{}}
