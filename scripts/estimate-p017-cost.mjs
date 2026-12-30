import {readFileSync,writeFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync('docs/p0-17/benchmark-local.json','utf8')).rows;
const rates={read:0.039/100000,write:0.117/100000,delete:0.013/100000,storage:0.117};
const scenarios=[];
for(const size of [[100,0],[500,10],[1000,30]])for(const edits of [2,20])for(const users of [100,1000,10000,100000]){
  const initial=rows.find(x=>x.count===size[0] && x.scenario==='initial');
  const update=rows.find(x=>x.count===size[0] && x.scenario==='password');
  const n=edits*30,parts=Math.ceil(initial.v40Bytes/300000),objects=update.objects;
  // Estimates include staging verification and rule dependencies for P0.17.
  // No free quota, discounts, retries, initial writes or cross-device polling are charged here.
  const inventory=initial.objects+n*objects,rotationObjects=initial.objects/12;
  const models={v40:{reads:n*(2*parts+5),writes:n*(parts+3),deletes:0,
      storageGiB:initial.v40Bytes*10/2**30,transferGiB:update.v40Bytes*n/2**30,functions:0},
    v41:{reads:n*(4*objects+10)+inventory+rotationObjects*4,writes:n*(objects+2)+rotationObjects+4,deletes:1,
      storageGiB:(initial.v41Bytes*(1+1/12)+update.v41Bytes*n)/2**30,
      transferGiB:(update.v41Bytes*n+initial.v41Bytes/12)/2**30,functions:n+Math.ceil(inventory/200)+3+1/12}};
  for(const model of Object.values(models)){
    for(const key of ['reads','writes','deletes','storageGiB','transferGiB','functions'])model[key]*=users;
    model.firestoreUsd=+(model.reads*rates.read+model.writes*rates.write+model.deletes*rates.delete+model.storageGiB*rates.storage).toFixed(4);
    model.internetUsdAt011=+(model.transferGiB*0.11).toFixed(4);
  }
  scenarios.push({entries:size[0],attachmentMiB:size[1],editsPerDay:edits,users,models});
}
writeFileSync('docs/p0-17/cost-scenarios.json',JSON.stringify({currency:'USD',rates,assumptions:'Monthly estimate; 10 retained V40 generations, all V41 revisions retained, one receiving device, no free tier, transfer at illustrative $0.11/GiB; excludes function compute, index overhead and retries.',scenarios},null,2)+'\n');
