// Planning estimate in USD/month, before free quotas, tax and discounts.
// Firestore Standard Frankfurt rates from cloud.google.com/firestore/pricing.
const groups=[
  {share:.50,mib:.25,changes:4},{share:.35,mib:2,changes:30},
  {share:.14,mib:10,changes:90},{share:.01,mib:40,changes:300}
];
for(const users of [100,1000,10000,100000]){
  const c={storedGiB:0,transferGiB:0,storage:0,reads:0,writes:0,deletes:0,transfer:0,functions:0};
  for(const {share,mib,changes} of groups){
    const n=Math.ceil(mib*1048576/300000), uploads=users*share*changes;
    const storage=users*share*(50*mib/1024*1.05+50*.002/1024);
    c.storedGiB+=storage;c.storage+=storage*.117;
    c.reads+=uploads*(5*n+20)*1.1*.039/100000;
    c.writes+=uploads*(n+4)*1.1*.117/100000;
    c.deletes+=uploads*(n+1)*.013/100000;
    const transfer=uploads*mib/1024*2*1.1;
    c.transferGiB+=transfer;c.transfer+=transfer*.12;
    c.functions+=uploads*2*.0000264;
  }
  c.total=c.storage+c.reads+c.writes+c.deletes+c.transfer+c.functions;
  console.log(users,JSON.stringify(Object.fromEntries(Object.entries(c).map(([k,v])=>[k,Number(v.toFixed(3))]))));
}
