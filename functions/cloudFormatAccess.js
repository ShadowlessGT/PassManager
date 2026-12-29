'use strict';

function requireMigrationAdmin(request) {
  if(!request.auth?.uid || request.auth.token?.parolaCloudMigrationAdmin!==true)
    throw Error('ADMIN_REQUIRED');
  return request.auth.uid;
}
function validateUid(uid) {
  if(typeof uid!=='string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid))throw Error('INVALID_CHANGE');
}
function validateChange(data) {
  validateUid(data?.uid);
  if(!['enabled','frozen'].includes(data.state) ||
    !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision<0)throw Error('INVALID_CHANGE');
}
/** Admin SDK only. An absent grant means legacy. Freezing never unlocks a migrated root. */
async function changeCloudFormatAccess(db,actor,data,serverTimestamp) {
  validateChange(data);
  if(typeof actor!=='string'||!actor||actor.includes('/'))throw Error('ADMIN_REQUIRED');
  const ref=db.doc('cloudFormatAccess/'+data.uid);
  const event=ref.collection('events').doc();
  return db.runTransaction(async tx=>{
    const old=await tx.get(ref);
    const revision=old.exists?old.data().revision:0;
    if(!Number.isSafeInteger(revision) || revision!==data.expectedRevision)throw Error('ACCESS_CONFLICT');
    const next={state:data.state,revision:revision+1,updatedAt:serverTimestamp(),updatedBy:actor};
    tx.set(ref,next);
    tx.set(event,{previousState:old.exists?old.data().state:'legacy',state:data.state,
      revision:revision+1,actor,at:serverTimestamp()});
    return {state:data.state,revision:revision+1};
  });
}
module.exports={requireMigrationAdmin,validateUid,validateChange,changeCloudFormatAccess};
