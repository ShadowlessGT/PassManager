'use strict';
const {Timestamp}=require('firebase-admin/firestore');
const AGE=48*60*60*1000;
// Only the trusted backend may mark a lease deleting. Head activation requires
// a committed lease in the same transaction, so deletion cannot race activation.
async function cleanupOwnChunkStaging(db,uid,now=Date.now()){
  if(typeof uid!=='string'||!uid)throw Error('IDENTITY_REQUIRED');
  const root=db.doc('vaults/'+uid), stages=root.collection('chunkStaging');
  const rate=root.collection('maintenance').doc('stagingCleanup');
  await db.runTransaction(async tx=>{
    const old=await tx.get(rate);
    if(old.exists && now-old.data().at<3600000)throw Error('RATE_LIMITED');
    tx.set(rate,{at:now});
  });
  let cleaned=0;
  for(const state of ['deleting','uploading']){
    const page=await stages.where('state','==',state).where('createdAt','<=',Timestamp.fromMillis(now-AGE))
      .orderBy('createdAt').limit(5).get();
    for(const item of page.docs){
      const ref=item.ref,id=ref.id;
      if(!/^[a-f0-9]{64}$/.test(id))continue;
      const locked=await db.runTransaction(async tx=>{
        const stage=await tx.get(ref),head=await tx.get(root.collection('chunkHeads').doc('current'));
        if(!stage.exists || !['uploading','deleting'].includes(stage.data().state) ||
          stage.data().createdAt.toMillis()>now-AGE || head.data()?.generationId===id)return false;
        tx.update(ref,{state:'deleting'});return true;
      });
      if(!locked)continue;
      const gen=root.collection('chunkGenerations').doc(id);
      const parts=await gen.collection('parts').get();
      if(parts.size>256)throw Error('INVALID_PART_COUNT');
      const batch=db.batch();
      for(const part of parts.docs)batch.delete(part.ref);
      batch.delete(gen);batch.delete(ref);await batch.commit();
      cleaned++;
    }
  }
  return {cleaned};
}
module.exports={cleanupOwnChunkStaging};
