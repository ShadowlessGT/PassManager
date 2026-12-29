// Read-only extraction of the public Cloud Firestore pricing page.
const html=await (await fetch('https://cloud.google.com/firestore/pricing?hl=en')).text();
const slash=String.fromCharCode(92);
const markers=[...html.matchAll(/Frankfurt \(europe-west3\)/g)].filter(m=>m.index>700000);
if(markers.length!==4)throw Error('Pricing page format changed');
for(const marker of markers){
  const section=html.slice(marker.index-3500,marker.index)
    .replaceAll(slash+'u003c','<').replaceAll(slash+'u003e','>');
  const rows=[];
  for(const match of section.matchAll(/<b>([^<]+)<\/b>/g)){
    const rest=section.slice(match.index+match[0].length,match.index+match[0].length+500);
    const price=rest.match(/\$[0-9.]+/);
    if(price)rows.push([match[1],price[0]]);
  }
  if(rows.some(([name,price])=>name==='Stored Data' && price==='$0.117'))
    console.log('Frankfurt monthly table',JSON.stringify(rows.slice(-9)));
}
