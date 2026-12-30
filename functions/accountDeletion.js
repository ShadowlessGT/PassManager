'use strict';

/**
 * Purge Firebase data owned by one authenticated account, then the Auth account.
 * Auth is removed last so a failed operation can be retried after sign-in.
 * Redeemed codes are deleted rather than reset: spent codes must NEVER become reusable.
 */
async function removeOwnAccount(uid, db = require('firebase-admin/firestore').getFirestore(), auth = require('firebase-admin/auth').getAuth()) {
  if (!uid || typeof uid !== 'string') throw new Error('Missing authenticated user identity');
  const vault = db.doc('vaults/' + uid);
  await db.recursiveDelete(db.doc('incrementalAccess/' + uid));
  await db.recursiveDelete(db.doc('incrementalQualificationAccounts/' + uid));
  await db.doc('incrementalGcLocks/' + uid).delete();
  // Includes nested chunk parts, even if a staging upload never created its manifest.
  // recursiveDelete is scoped to this authenticated user's vault subtree.
  await db.recursiveDelete(vault);
  await db.recursiveDelete(db.doc('cloudFormatAccess/' + uid));
  await db.doc('accessEntitlements/' + uid).delete();
  await db.doc('redemptionAttempts/' + uid).delete();
  // Remove the authenticated account's own purchase binding. The actual
  // Google Play purchase remains owned by its Google account and can be
  // restored to a new Firebase account after verified checkout.
  const tokenRef = db.doc('playTokensByUser/' + uid);
  const saved = await tokenRef.get();
  if (saved.exists && saved.data()?.tokenHash) {
    const claimRef = db.doc('playPurchases/' + saved.data().tokenHash);
    const claim = await claimRef.get();
    if (claim.exists && claim.data()?.uid === uid) await claimRef.delete();
  }
  await tokenRef.delete();
  const created = await db.collection('redeemCodes').where('createdBy', '==', uid).get();
  for (const record of created.docs) await record.ref.update({ createdBy: null });
  const redeemed = await db.collection('redeemCodes').where('redeemedBy', '==', uid).get();
  for (const record of redeemed.docs) await record.ref.delete();
  await auth.deleteUser(uid);
  return { deleted: true };
}
module.exports = { removeOwnAccount };
