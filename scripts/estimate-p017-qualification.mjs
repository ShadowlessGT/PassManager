import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

// Planning model, not a billing export. All rates and assumptions are explicit.
const rows=JSON.parse(readFileSync('docs/p0-17/benchmark-local.json','utf8')).rows;
const rate={read:0.039/100000,write:0.117/100000,delete:0.013/100000,
  storage:0.117,egress:0.11,cpu:0.000024,ram:0.0000025,request:0.40/1000000};
const a={monthsOfHistory:6,legacyGenerations:10,retryFraction:0.05,indexOverhead:0.15,
  cpuSecondsPerCall:0.5,ramGiB:0.25,gcPageSeconds:2,rotationsPerYear:1,receivers:1};
const GiB=2**30, scenarios=[];
for(const count of [100,500,1000])for(const editsPerDay of [2,20])for(const users of [100,1000,10000,100000]){
  const row=s=>rows.find(r=>r.count===count && r.scenario===s);
  const initial=row('initial'),edit=row('password'),n=30*editsPerDay,rot=a.rotationsPerYear/12;
  const parts=Math.ceil(initial.v40Bytes/300000);
  const inventory=Math.ceil(initial.objects+edit.objects*n*a.monthsOfHistory+initial.objects*rot);
  const pages=Math.ceil(inventory/200);
  // Read costs include estimated security-rule dependencies and activation transactions.
  // Uploads are ingress. Egress here is the other device's downloads.
  const models={
    v40:{reads:n*(parts*2+5),writes:n*(parts+3),deletes:0,
      bytesStored:initial.v40Bytes*a.legacyGenerations,download:edit.v40Bytes*n*a.receivers,
      calls:0,extraSeconds:0},
    v41:{reads:n*(edit.objects*4+10)+inventory+pages*3+rot*(initial.objects*4+10),
      writes:n*(edit.objects+2)+rot*(initial.objects+2),deletes:0,
      bytesStored:initial.v41Bytes+edit.v41Bytes*n*a.monthsOfHistory+initial.v41Bytes*rot,
      download:(edit.v41Bytes*n+initial.v41Bytes*rot)*a.receivers,
      calls:n+rot+pages+2,extraSeconds:pages*a.gcPageSeconds}
  };
  for(const m of Object.values(models)){
    m.reads=Math.ceil(m.reads*(1+a.retryFraction)*users);m.writes=Math.ceil(m.writes*users);
    m.deletes*=users;m.calls=Math.ceil(m.calls*(1+a.retryFraction)*users);
    m.storageGiB=m.bytesStored*users*(1+a.indexOverhead)/GiB;
    m.egressGiB=m.download*(1+a.retryFraction)*users/GiB;
    const seconds=(m.calls*a.cpuSecondsPerCall+m.extraSeconds*users);
    m.firestoreUsd=m.reads*rate.read+m.writes*rate.write+m.deletes*rate.delete+m.storageGiB*rate.storage;
    m.networkUsd=m.egressGiB*rate.egress;
    m.functionsUsd=seconds*(rate.cpu+a.ramGiB*rate.ram)+m.calls*rate.request;
    m.totalUsd=+(m.firestoreUsd+m.networkUsd+m.functionsUsd).toFixed(4);
    delete m.bytesStored;delete m.download;delete m.extraSeconds;
    for(const k of ['storageGiB','egressGiB','firestoreUsd','networkUsd','functionsUsd'])m[k]=+m[k].toFixed(5);
  }
  assert.ok(models.v41.totalUsd>0 && models.v40.totalUsd>0);
  scenarios.push({entries:count,editsPerDay,users,models});
}
writeFileSync('docs/p0-17/qualification-costs.json',JSON.stringify({currency:'USD',rates:rate,assumptions:a,
  scope:'Monthly steady-state scenario; no free quota. Estimates, not billing measurements. One writer and one receiver; password edits; six months of V41 history; 10 V40 generations. Initial migration and exceptional orphan re-verification excluded.',scenarios},null,2)+'\n');
