'use strict';

function requireMigrationAdmin(request) {
  if(!request.auth?.uid || request.auth.token?.parolaCloudMigrationAdmin!==true)
    throw Error('ADMIN_REQUIRED');
  return request.auth.uid;
}
// A previously issued ID token can retain a removed claim until it expires.
// Check the current Auth record as well before performing administrative work.
async function requireCurrentMigrationAdmin(request,auth) {
  const uid=requireMigrationAdmin(request);
  const user=await auth.getUser(uid);
  if(user.disabled || user.customClaims?.parolaCloudMigrationAdmin!==true)throw Error('ADMIN_REQUIRED');
  const validAfter=Date.parse(user.tokensValidAfterTime||'');
  const authTime=Number(request.auth.token?.auth_time)*1000;
  if(Number.isFinite(validAfter) && (!Number.isFinite(authTime) || authTime<validAfter))throw Error('ADMIN_REQUIRED');
  return uid;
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
module.exports={requireMigrationAdmin,requireCurrentMigrationAdmin,validateUid,validateChange,changeCloudFormatAccess};
