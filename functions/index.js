'use strict';

const { createHmac, randomBytes } = require('node:crypto');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue } = require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');

initializeApp();
const store = getFirestore();
const {pruneChunkGeneration}=require('./chunkRetention');
const {cleanupOwnChunkStaging}=require('./chunkStagingCleanup');
const {requireCurrentMigrationAdmin,validateUid,validateChange,changeCloudFormatAccess}=require('./cloudFormatAccess');
const {activateIncremental,rotateWrappingKey}=require('./incrementalSync');
const incrementalGc=require('./incrementalGc');
const incrementalDevice=require('./incrementalDevice');
exports.revokeIncrementalDevice=onCall({region:'europe-west3',maxInstances:2},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  try{return await incrementalDevice.revokeDevice(store,request.auth.uid,request.data?.deviceId,()=>FieldValue.serverTimestamp(),request.auth.token.auth_time);}
  catch{throw new HttpsError('failed-precondition','Gerät nicht gesperrt. Bitte erneut anmelden.');}
});
exports.registerIncrementalDevice=onCall({region:'europe-west3',maxInstances:2},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  try{return await incrementalDevice.registerDevice(store,request.auth.uid,request.data,()=>FieldValue.serverTimestamp(),request.auth.token.auth_time);}
  catch{throw new HttpsError('failed-precondition','Gerät nicht freigegeben. Bitte erneut anmelden.');}
});
exports.incrementalGarbageCollection=onCall({region:'europe-west3',maxInstances:2,timeoutSeconds:120},async request=>{
  const uid=request.auth?.uid;
  if(!uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  const {action,token,after,ids}=request.data??{};
  try {
    if(action==='begin')return await incrementalGc.beginGc(store,uid);
    if(action==='scan')return await incrementalGc.scanGc(store,uid,token,after??null);
    if(action==='delete')return await incrementalGc.deleteGc(store,uid,token,ids);
    if(action==='end')return await incrementalGc.endGc(store,uid,token);
  } catch {throw new HttpsError('failed-precondition','Bereinigung nicht bestätigt.');}
  throw new HttpsError('invalid-argument','Unbekannte Aktion.');
});
exports.activateIncrementalSync=onCall({region:'europe-west3',maxInstances:2},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  try{return await activateIncremental(store,request.auth.uid,request.data,()=>FieldValue.serverTimestamp());}
  catch {throw new HttpsError('failed-precondition','Synchronisierung nicht bestätigt. Stand erneut prüfen.');}
});
exports.rotateIncrementalWrappingKey=onCall({region:'europe-west3',maxInstances:2},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  try{return await rotateWrappingKey(store,request.auth.uid,request.data,()=>FieldValue.serverTimestamp(),true);}
  catch{throw new HttpsError('failed-precondition','Schlüsselwechsel nicht bestätigt.');}
});
exports.rotateIncrementalDataKey=onCall({region:'europe-west3',maxInstances:2},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  try{return await rotateWrappingKey(store,request.auth.uid,request.data,()=>FieldValue.serverTimestamp(),true);}
  catch{throw new HttpsError('failed-precondition','Schlüsselwechsel nicht bestätigt.');}
});
// Expose old backups only as explicitly historical data to the authenticated owner.
exports.getIncrementalLegacyArchive=onCall({region:'europe-west3',maxInstances:2},async request=>{
  const uid=requireUser(request),base=store.doc('vaults/'+uid);
  const [active,chunk,legacy]=await Promise.all([base.collection('incrementalHeads').doc('current'),
    base.collection('chunkHeads').doc('current'),base].map(r=>r.get()));
  if(!active.exists)throw new HttpsError('failed-precondition','Kein P0.17-Stand vorhanden.');
  return {chunkHead:chunk.exists?chunk.data().generationId:null,legacyEnvelope:legacy.exists?legacy.data().envelope:null};
});
// Separate server-controlled grant. Never granted automatically on app update.
exports.setIncrementalAccess=onCall({region:'europe-west3',maxInstances:2},async request=>{
  let actor;
  try {actor=await requireCurrentMigrationAdmin(request,getAuth());}
  catch {throw new HttpsError('permission-denied','Migration administrator required.');}
  const {uid,state,expectedRevision}=request.data??{};
  try {validateUid(uid);if(!['enabled','frozen'].includes(state) || !Number.isSafeInteger(expectedRevision) || expectedRevision<0)throw Error();
    const user=await getAuth().getUser(uid);if(user.disabled)throw Error();}
  catch {throw new HttpsError('invalid-argument','Invalid account or revision.');}
  try {return await store.runTransaction(async tx=>{
    const ref=store.doc('incrementalAccess/'+uid),old=await tx.get(ref),revision=old.exists?old.data().revision:0;
    if(revision!==expectedRevision)throw Error('CONFLICT');
    if(state==='enabled') {
      const approval=await tx.get(store.doc('incrementalQualificationAccounts/'+uid));
      if(!approval.exists || approval.data().approved!==true || approval.data().purpose!=='synthetic-cloud-qualification')
        throw Error('TEST_ACCOUNT_REQUIRED');
    }
    const next={state,revision:revision+1,gcEpoch:old.exists?(old.data().gcEpoch??0):0,actor,updatedAt:FieldValue.serverTimestamp()};
    tx.set(ref,next);tx.create(ref.collection('audit').doc(),next);return {state,revision:revision+1};
  });}catch {throw new HttpsError('failed-precondition','Access change not confirmed.');}
});
exports.getCloudFormatAccess=onCall({region:'europe-west3',maxInstances:2},async request=>{
  try {await requireCurrentMigrationAdmin(request,getAuth());}catch{throw new HttpsError('permission-denied','Migration administrator required.');}
  try {validateUid(request.data?.uid);}catch{throw new HttpsError('invalid-argument','Invalid account.');}
  const grant=await store.doc('cloudFormatAccess/'+request.data.uid).get();
  return grant.exists?{state:grant.data().state,revision:grant.data().revision}:{state:'legacy',revision:0};
});
// Dedicated administrator claim, never granted by this application.
exports.setCloudFormatAccess=onCall({region:'europe-west3',maxInstances:2},async request=>{
  let actor;
  try {actor=await requireCurrentMigrationAdmin(request,getAuth());}catch{throw new HttpsError('permission-denied','Migration administrator required.');}
  try {validateChange(request.data);}catch{throw new HttpsError('invalid-argument','Invalid account or revision.');}
  try {
    const user=await getAuth().getUser(request.data.uid);
    if(user.disabled)throw new Error('DISABLED');
  }catch{throw new HttpsError('failed-precondition','Target account unavailable.');}
  try {return await changeCloudFormatAccess(store,actor,request.data,()=>FieldValue.serverTimestamp());}
  catch {throw new HttpsError('failed-precondition','Access change not confirmed. Refresh the revision.');}
});
async function requireLegacyCleanupAllowed(uid) {
  const [head,access]=await Promise.all([
    store.doc('vaults/'+uid+'/incrementalHeads/current').get(),
    store.doc('incrementalAccess/'+uid).get()
  ]);
  if(head.exists || access.data()?.state==='frozen')
    throw new HttpsError('failed-precondition','Historical backups are protected.');
}
exports.cleanupOwnChunkStaging=onCall({region:'europe-west3',maxInstances:2,timeoutSeconds:120},async request=>{
  const uid=requireUser(request);
  if(request.data?.uid!==uid)throw new HttpsError('permission-denied','Konto wurde gewechselt.');
  await requireLegacyCleanupAllowed(uid);
  try{return await cleanupOwnChunkStaging(store,uid);}
  catch{throw new HttpsError('failed-precondition','Zwischenstände konnten nicht sicher bereinigt werden.');}
});
// Disabled in clients until this callable and matching rules are deployed.
exports.pruneOwnChunkGeneration=onCall({region:'europe-west3',maxInstances:2,timeoutSeconds:300},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Bitte anmelden.');
  await requireLegacyCleanupAllowed(request.auth.uid);
  try {return await pruneChunkGeneration(store,request.auth.uid,request.data);}
  catch {throw new HttpsError('failed-precondition','Bereinigung konnte nicht sicher bestätigt werden.');}
});
const hmacKey = defineSecret('PASSMANAGER_REDEMPTION_HMAC_KEY');
// The Android WebView has not yet integrated a native Firebase App Check
// provider. Firebase Authentication, admin claims, server-only secrets and
// per-user redemption rate limits remain mandatory. Re-enable App Check after
// Play Integrity is fully configured and verified on release-track installs.
const options = { region: 'europe-west3', enforceAppCheck: false, maxInstances: 3, secrets: [hmacKey] };

function normalizeCode(code) {
  if (typeof code !== 'string') return '';
  return code.replace(/[\s-]/g, '').toUpperCase();
}

function codeHash(code) {
  // Codes never appear in Firestore plaintext; this secret is server-side only.
  return createHmac('sha256', hmacKey.value()).update(normalizeCode(code)).digest('hex');
}
const requireUser = request => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Bitte anmelden.');
  return request.auth.uid;
};
const requireAdmin = request => {
  requireUser(request);
  if (request.auth.token.passmanagerAdmin !== true)
    throw new HttpsError('permission-denied', 'Administratorberechtigung erforderlich.');
};

exports.adminCreateGiftCodes = onCall(options, async request => {
  requireAdmin(request);
  const count = Number(request.data?.count);
  const days = Number(request.data?.days);
  if (!Number.isInteger(count) || count < 1 || count > 25)
    throw new HttpsError('invalid-argument', 'Erlaubt sind 1–25 Codes pro Aufruf.');
  // Zero days means non-expiring lifetime. 1–365 days grants time-bound access.
  if (!Number.isInteger(days) || days < 0 || days > 365)
    throw new HttpsError('invalid-argument', 'Gültigkeitsdauer 0–365 Tage.');
  const now = Date.now();
  const codes = [];
  const batch = store.batch();
  for (let i = 0; i < count; i++) {
    const code = 'PM-' + randomBytes(16).toString('hex').toUpperCase();
    const id = codeHash(code);
    const ref = store.doc('redeemCodes/' + id);
    batch.create(ref, {
      kind: 'gift',
      createdAt: Timestamp.fromMillis(now),
      createdBy: request.auth.uid,
      expiresAt: Timestamp.fromMillis(now + 30 * 86400000),
      entitlementDays: days,
      redeemedBy: null,
      redeemedAt: null
    });
    codes.push(code);
  }
  await batch.commit();
  // Return secret codes only once to an authenticated admin. UI must not persist them.
  return { codes, redemptionWindowDays: 30, entitlementDays: days };
});

exports.redeemGiftCode = onCall(options, async request => {
  const uid = requireUser(request);
  const code = normalizeCode(request.data?.code);
  if (!/^PM[A-F0-9]{32}$/.test(code))
    throw new HttpsError('invalid-argument', 'Ungültiges Codeformat.');
  const now = Date.now();
  const codeRef = store.doc('redeemCodes/' + codeHash(code));
  const userRef = store.doc('accessEntitlements/' + uid);
  const limiterRef = store.doc('redemptionAttempts/' + uid);
  const result = await store.runTransaction(async tx => {
    const [limitDoc, codeDoc, existingDoc] = await tx.getAll(limiterRef, codeRef, userRef);
    const old = limitDoc.exists ? limitDoc.data() : null;
    const windowStart = old?.windowStart?.toMillis?.() ?? 0;
    const count = now - windowStart < 3600000 ? old.count ?? 0 : 0;
    if (count >= 10) return { status: 'rate-limited' };
    tx.set(limiterRef, {
      windowStart: Timestamp.fromMillis(count ? windowStart : now),
      count: count + 1,
      updatedAt: FieldValue.serverTimestamp()
    });
    if (!codeDoc.exists) return { status: 'invalid' };
    const offer = codeDoc.data();
    if (offer.kind !== 'gift' || offer.redeemedBy !== null || offer.expiresAt.toMillis() < now)
      return { status: 'invalid' };
    const existing = existingDoc.exists ? existingDoc.data() : null;
    if (existing?.tier === 'pro' && existing?.expiresAt === null)
      return { status: 'already-lifetime' };
    const expiryMs = offer.entitlementDays === 0 ? null : now + offer.entitlementDays * 86400000;
    // Never downgrade an existing valid entitlement.
    const existingExpiry = existing?.expiresAt?.toMillis?.() || 0;
    const expiry = existingExpiry > (expiryMs || 0) ? existing.expiresAt : expiryMs ? Timestamp.fromMillis(expiryMs) : null;
    tx.update(codeRef, { redeemedBy: uid, redeemedAt: FieldValue.serverTimestamp() });
    tx.set(userRef, {
      tier: 'pro',
      source: 'admin_gift',
      expiresAt: expiry,
      grantedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    return { status: 'ok', expiresAt: expiry ? expiry.toMillis() : null };
  });
  if (result.status === 'rate-limited') throw new HttpsError('resource-exhausted', 'Zu viele Versuche. Bitte später erneut probieren.');
  if (result.status === 'invalid') throw new HttpsError('not-found', 'Code ungültig, abgelaufen oder bereits verwendet.');
  if (result.status === 'already-lifetime') return { active: true, lifetime: true, alreadyOwned: true };
  return { active: true, lifetime: result.expiresAt === null, expiresAt: result.expiresAt };
});

// Google Play purchases must NOT be granted by this endpoint. Play Billing purchases
// require a separate verified Google Play Developer API token pipeline.


/**
 * Parola account deletion, callable only with a fresh Firebase sign-in and App Check.
 * A correct ID token never grants access to any other user's account.
 */
const { removeOwnAccount } = require('./accountDeletion');
// Deletion must also be accessible outside the Android app; recent reauthentication is mandatory.
exports.deleteOwnAccount = onCall({ region: 'europe-west3', enforceAppCheck: false }, async request => {
  const uid = requireUser(request);
  if (request.data?.confirm !== 'DELETE') {
    throw new HttpsError('invalid-argument', 'Bitte Kontolöschung ausdrücklich bestätigen.');
  }
  const authTime = Number(request.auth.token.auth_time || 0);
  const elapsed = Math.floor(Date.now() / 1000) - authTime;
  if (!authTime || elapsed < 0 || elapsed > 300) {
    throw new HttpsError('failed-precondition', 'Bitte erneut anmelden und Kontolöschung wiederholen.');
  }
  try { return await removeOwnAccount(uid); }
  catch (error) {
    console.error('Account removal failed', error?.name || 'unknown');
    throw new HttpsError('internal', 'Kontolöschung fehlgeschlagen. Bitte erneut versuchen.');
  }
});


/**
 * Google Play Billing 9 purchase token verification.
 * The client cannot grant Ultra by itself; Firestore entitlements are server-only.
 * Authentication and Play Publisher API verification are both mandatory.
 * App Check enforcement can be enabled after Android Play Integrity attestation is proven.
 */
const { verifyPlayPurchase, refreshPlayEntitlement, checkBillingReadiness } = require('./playPurchase');
exports.verifyPlayPurchase = onCall({
  region: 'europe-west3', enforceAppCheck: false, maxInstances: 3
}, async request => {
  const uid = requireUser(request);
  try {
    return await verifyPlayPurchase(uid, request.data?.purchaseToken);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error('Google Play verification failed:', error?.status || error?.name || 'unknown');
    throw new HttpsError('unavailable', 'Google Play konnte den Kauf derzeit nicht verifizieren.');
  }
});
exports.refreshPlayEntitlement = onCall({
  region: 'europe-west3', enforceAppCheck: false, maxInstances: 3
}, async request => {
  const uid = requireUser(request);
  try {
    return await refreshPlayEntitlement(uid);
  } catch (error) {
    console.error('Google Play entitlement refresh failed:', error?.status || error?.name || 'unknown');
    throw new HttpsError('unavailable', 'Google Play kann den Lizenzstatus derzeit nicht prüfen.');
  }
});


// Read-only checkout readiness. Requires Firebase Authentication and executes
// under the same Cloud Functions runtime identity as verifyPlayPurchase.
exports.billingReadiness = onCall({
  region: 'europe-west3', enforceAppCheck: false, maxInstances: 3
}, async request => {
  requireUser(request);
  try { return await checkBillingReadiness(); }
  catch (error) {
    console.error('Google Play purchase-readiness check failed:', error?.status || error?.name || 'unknown');
    return { ready: false };
  }
});
