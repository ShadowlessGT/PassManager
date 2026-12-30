import {createServer} from 'vite';
import {performance} from 'node:perf_hooks';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
const rows=[];
try {
  const {deriveVaultKey,newSalt,encryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
  const {blankEntry,newVault}=await vite.ssrLoadModule('/src/types.ts');
  const {planIncremental,restoreIncremental}=await vite.ssrLoadModule('/src/incrementalVault.ts');
  const salt=newSalt(),master=await deriveVaultKey('synthetic benchmark only',salt);
  const identity={uid:'benchmark',vaultId:crypto.randomUUID(),master};
  const sizes=process.argv.includes('--capacity')?[[1000,54]]:[[100,0],[500,10],[1000,30]];
  const bytes=x=>Buffer.byteLength(JSON.stringify(x));
  async function measure(fn){const cpu=process.cpuUsage(),start=performance.now();const value=await fn();
    const usage=process.cpuUsage(cpu);return {value,ms:+(performance.now()-start).toFixed(1),cpuMs:+((usage.user+usage.system)/1000).toFixed(1)};}
  for(const [count,mib] of sizes){
    const vault=newVault();vault.entries=Array.from({length:count},(_,i)=>({...blankEntry(),title:'Synthetic '+i,password:'test-'+i}));
    if(mib)vault.entries[0].images=['data:application/octet-stream;base64,'+'A'.repeat(mib*1024*1024)];
    const initial=await measure(()=>planIncremental(identity,vault));
    const store=new Map(initial.value.objects.map(o=>[o.context.revision,o]));
    const full=await measure(()=>encryptVault(vault,master,salt));
    rows.push({count,mib,scenario:'initial',v40Bytes:bytes(full.value),v41Bytes:initial.value.objects.reduce((n,o)=>n+bytes(o),0),v40Ms:full.ms,v41Ms:initial.ms,v41CpuMs:initial.cpuMs,objects:initial.value.objects.length});
    const restore=await measure(()=>restoreIncremental(identity,initial.value.snapshot.root,async r=>store.get(r.revision)));
    assert.deepEqual(JSON.parse(JSON.stringify(restore.value.vault)),vault);
    rows.push({count,mib,scenario:'restore',v41Ms:restore.ms,v41CpuMs:restore.cpuMs,objects:store.size});
    const scenarios={password:v=>{v.entries[1].password='updated';},note:v=>{v.entries[1].notes='updated';},
      add:v=>{v.entries.push({...blankEntry(),title:'new'});},delete:v=>{v.entries.pop();},
      image:v=>{v.entries[1].images=['data:image/png;base64,'+'B'.repeat(128*1024)];},
      attachment:v=>{v.entries[1].images=['data:application/octet-stream;base64,'+'B'.repeat(2*1024*1024)];},
      ten:v=>{for(let i=0;i<10;i++)v.entries[i].notes='change '+i;},
      offline100:v=>{for(let i=0;i<100;i++)v.entries[i].notes='offline '+i;}};
    for(const [scenario,change] of Object.entries(scenarios)){
      const next=structuredClone(vault);change(next);
      const deleted=scenario==='delete'?{entries:[vault.entries.at(-1).id]}:{};
      const v40=await measure(()=>encryptVault(next,master,salt));
      const v41=await measure(()=>planIncremental(identity,next,initial.value.snapshot,deleted));
      const oldBytes=bytes(v40.value),newBytes=v41.value.objects.reduce((n,o)=>n+bytes(o),0);
      rows.push({count,mib,scenario,v40Bytes:oldBytes,v41Bytes:newBytes,savingPct:+(100*(1-newBytes/oldBytes)).toFixed(2),
        v40Ms:v40.ms,v41Ms:v41.ms,v41CpuMs:v41.cpuMs,objects:v41.value.objects.length});
    }
  }
  const report={date:new Date().toISOString(),runtime:process.version,platform:process.platform,peakProcessRssKiB:process.resourceUsage().maxRSS,
    scope:'Local synthetic encryption and JSON payload sizes; no network or Firestore billing measured.',rows};
  const path=process.argv.includes('--capacity')?'docs/p0-17/benchmark-capacity.json':'docs/p0-17/benchmark-local.json';
  writeFileSync(path,JSON.stringify(report,null,2)+'\n');console.log(`Wrote ${path}; ${rows.length} measurements.`);
} finally {await vite.close();}
