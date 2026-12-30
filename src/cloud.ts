import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, EmailAuthProvider, GoogleAuthProvider, signInWithCredential, signInWithPopup, reauthenticateWithCredential, reauthenticateWithPopup, linkWithCredential,linkWithPopup,unlink,reload, deleteUser, connectAuthEmulator } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { getFirestore, initializeFirestore, connectFirestoreEmulator, doc, getDocFromServer, deleteDoc, collection, getDocsFromServer, query, orderBy, limit } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import type { EncryptedEnvelope } from './crypto';
import {uploadEncryptedGeneration,pruneEncryptedGenerations} from './cloudGenerations';
import {chunkedCloudEnabled, checkCloudCapacity, uploadChunked, downloadChunked, listChunkMetadataPage,downloadChunkGeneration,planChunkPrune,needsChunkMigration} from './chunkedCloud';
import {cloudFormatMode,type CloudFormatMode} from './cloudFormatPolicy';
import {resolveIncrementalStatus,type IncrementalStatus} from './incrementalStatus';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const cloudConfigured = Object.values(firebaseConfig).every(Boolean);
const app = cloudConfigured ? (getApps().length ? getApp() : initializeApp(firebaseConfig)) : null;
const auth = app ? (typeof window==='undefined'?getAuth(app):initializeAuth(app, { persistence:[indexedDBLocalPersistence,browserLocalPersistence], popupRedirectResolver:browserPopupRedirectResolver })) : null;
// Android WebView can buffer streaming WebChannel responses. Force long polling
// only for the isolated emulator lab; production settings remain unchanged.
const labTransport=Boolean(import.meta.env.DEV && import.meta.env.VITE_P017_LOCAL_LAB==='true' &&
  import.meta.env.VITE_P017_EMULATORS==='true' && firebaseConfig.projectId?.startsWith('demo-'));
const db = app ? (labTransport ? initializeFirestore(app,{experimentalForceLongPolling:true}) : getFirestore(app)) : null;
// P0.17 qualification is deliberately restricted to a local demo project.
export const incrementalEmulatorLab=labTransport;
// Candidate builds remain opt-in. The server grant and explicit migration
// consent are still required for each account before this path can write.
export const incrementalReleaseCandidate=Boolean(!import.meta.env.DEV &&
  import.meta.env.VITE_PAROLA_ACCOUNT_SYNC==='true' && firebaseConfig.projectId==='password-manager-parola');
export const incrementalLabEnabled=incrementalEmulatorLab || incrementalReleaseCandidate;
export async function cloudIncrementalStatus(uid:string):Promise<IncrementalStatus> {
  if(!incrementalLabEnabled || !db || cloudUid()!==uid)throw new Error('SYNC_ACCESS_REQUIRED');
  const [access,head]=await Promise.all([
    getDocFromServer(doc(db,'incrementalAccess',uid)),
    getDocFromServer(doc(db,'vaults',uid,'incrementalHeads','current'))
  ]);
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  return resolveIncrementalStatus(access.data()?.state,head.exists());
}
if(incrementalEmulatorLab && app && auth && db) {
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  connectFirestoreEmulator(db,'127.0.0.1',8080);
  connectFunctionsEmulator(getFunctions(app,'europe-west3'),'127.0.0.1',5001);
}

export async function incrementalLabConnection(uid:string) {
  if(!incrementalLabEnabled || !app || !db || cloudUid()!==uid)throw new Error('SYNC_LAB_DISABLED');
  const [access,head]=await Promise.all([getDocFromServer(doc(db,'incrementalAccess',uid)),
    getDocFromServer(doc(db,'vaults',uid,'incrementalHeads','current'))]);
  if(cloudUid()!==uid || access.data()?.state==='frozen')throw new Error('SYNC_ACCESS_REQUIRED');
  return {db,functions:getFunctions(app,'europe-west3'),head:head.exists()?head.data():null};
}

export function cloudUid(): string | null { return auth?.currentUser?.uid ?? null; }
/** Only call from an explicit user action. Existing cloud consent cannot authorize a format change. */
export async function cloudAccountFormat(uid:string):Promise<CloudFormatMode> {
  if(!chunkedCloudEnabled || !db)return 'legacy';
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  const [access,head]=await Promise.all([
    getDocFromServer(doc(db,'cloudFormatAccess',uid)),
    getDocFromServer(doc(db,'vaults',uid,'chunkHeads','current'))
  ]);
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  return cloudFormatMode(access.data()?.state,head.exists());
}
export async function checkCloudUploadCapacity(uid:string,length:number):Promise<void> {
  const mode=await cloudAccountFormat(uid);
  if(mode==='read-only')throw new Error('CLOUD_FORMAT_FROZEN');
  if(mode==='legacy') {if(length>=900000)throw new Error('CLOUD_TOO_LARGE');}
  else checkCloudCapacity(length);
}
export async function confirmChunkCloudCompatibility(uid:string):Promise<boolean> {
  if(!chunkedCloudEnabled)return true;
  const mode=await cloudAccountFormat(uid);
  if(mode==='read-only')throw new Error('CLOUD_FORMAT_FROZEN');
  if(mode==='legacy')return true;
  const key='parola.chunk-consent-v1:'+uid;
  if(localStorage.getItem(key)==='yes')return true;
  if(!window.confirm('Segmentierte Cloud-Sicherung aktivieren? Ältere Parola-Versionen können dieses Konto danach nicht mehr für Cloud-Sicherungen verwenden. Lokale Tresore bleiben erhalten.'))return false;
  localStorage.setItem(key,'yes');return true;
}
export async function cloudNeedsChunkMigration(uid:string):Promise<boolean> {
  if(!chunkedCloudEnabled || !db)return false;
  if(await cloudAccountFormat(uid)!=='chunked')return false;
  return needsChunkMigration(db,uid,cloudUid);
}
export function cloudEmail(): string | null {
  return auth?.currentUser?.email ?? null;
}

export async function cloudSignIn(email: string, password: string, createAccount: boolean): Promise<void> {
  if (!auth) throw new Error('Firebase ist noch nicht konfiguriert.');
  await auth.authStateReady();
  if (createAccount) await createUserWithEmailAndPassword(auth, email, password);
  else await signInWithEmailAndPassword(auth, email, password);
}

export function cloudHasGoogleProvider(): boolean {
  return Boolean(auth?.currentUser?.providerData.some(provider => provider.providerId === 'google.com'));
}

/** Google authenticates the optional cloud account, never the local encrypted vault. */
export async function cloudSignInWithGoogle(): Promise<void> {
  if (!auth) throw new Error('Firebase ist noch nicht konfiguriert.');
  await auth.authStateReady();
  if (Capacitor.isNativePlatform()) {
    const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    const idToken = result.credential?.idToken;
    if (!idToken) throw new Error('Google hat kein gültiges Anmeldetoken zurückgegeben.');
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  } else {
    await signInWithPopup(auth, new GoogleAuthProvider());
  }
}

async function reauthenticateGoogleAccount(user: NonNullable<typeof auth>['currentUser']): Promise<void> {
  if (!user) throw new Error('Kein Google-Konto angemeldet.');
  if (Capacitor.isNativePlatform()) {
    const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    const idToken = result.credential?.idToken;
    if (!idToken) throw new Error('Google hat kein gültiges Anmeldetoken zurückgegeben.');
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(idToken));
  } else {
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
  }
}

export type AccountMethod='password'|'google.com';
export function cloudAccountMethods():AccountMethod[] {
  return (auth?.currentUser?.providerData??[]).map(p=>p.providerId)
    .filter((p):p is AccountMethod=>p==='password'||p==='google.com');
}
async function reauthenticateMethod(method:AccountMethod,password:string) {
  const user=auth?.currentUser;if(!user)throw Error('ACCOUNT_REQUIRED');
  if(method==='password'){
    if(!user.email || !password)throw Error('PASSWORD_REQUIRED');
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));
  }else await reauthenticateGoogleAccount(user);
  if(auth?.currentUser?.uid!==user.uid)throw Error('ACCOUNT_CHANGED');
  return user;
}
export async function cloudLinkMethod(method:AccountMethod,reauth:AccountMethod,password:string,newPassword:string) {
  const user=await reauthenticateMethod(reauth,password),uid=user.uid;
  if(cloudAccountMethods().includes(method))throw Error('METHOD_EXISTS');
  if(method==='password'){
    if(!user.email || newPassword.length<6)throw Error('PASSWORD_REQUIRED');
    await linkWithCredential(user,EmailAuthProvider.credential(user.email,newPassword));
  }else if(Capacitor.isNativePlatform()){
    const result=await FirebaseAuthentication.signInWithGoogle({skipNativeAuth:true});
    const token=result.credential?.idToken;if(!token)throw Error('GOOGLE_CREDENTIAL_REQUIRED');
    await linkWithCredential(user,GoogleAuthProvider.credential(token));
  }else await linkWithPopup(user,new GoogleAuthProvider());
  if(auth?.currentUser?.uid!==uid)throw Error('ACCOUNT_CHANGED');
  await reload(user);
}
export async function cloudUnlinkMethod(method:AccountMethod,remaining:AccountMethod,password:string) {
  if(method===remaining || !cloudAccountMethods().includes(remaining))throw Error('LAST_METHOD');
  const user=await reauthenticateMethod(remaining,password),uid=user.uid;
  if(!cloudAccountMethods().includes(method) || !cloudAccountMethods().includes(remaining))throw Error('LAST_METHOD');
  await unlink(user,method);
  if(auth?.currentUser?.uid!==uid)throw Error('ACCOUNT_CHANGED');
  await reload(user);
}

export async function cloudSignOut(): Promise<void> {
  if (auth) await signOut(auth);
}

function requireCloudUser(): string {
  if (!auth?.currentUser || !db) throw new Error('Bitte zuerst bei Firebase anmelden.');
  return auth.currentUser.uid;
}

function cloudDeviceId():string {
  const key='parola.cloud.deviceId.v1';
  let id=localStorage.getItem(key);
  if(!id) {id=crypto.randomUUID(); localStorage.setItem(key,id);}
  return id;
}

export async function cloudUpload(envelope:EncryptedEnvelope,expectedRevision:string|null,expectedUid:string,isAllowed?:()=>boolean):Promise<void> {
  await auth?.authStateReady();
  const uid=requireCloudUser();
  if(uid!==expectedUid)throw new Error('ACCOUNT_CHANGED');
  await checkCloudUploadCapacity(uid,envelope.ciphertext.length);
  const authorizedUid=()=>isAllowed && !isAllowed()?null:cloudUid();
  const mode=await cloudAccountFormat(uid);
  if(mode==='read-only')throw new Error('CLOUD_FORMAT_FROZEN');
  if(mode==='chunked') {
    if(import.meta.env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')throw new Error('CLOUD_BACKEND_REQUIRED');
    if(localStorage.getItem('parola.chunk-consent-v1:'+uid)!=='yes')throw new Error('CLOUD_CHUNK_CONSENT');
    await uploadChunked(db!,uid,authorizedUid,envelope,expectedRevision,cloudDeviceId()); return;
  }
  await uploadEncryptedGeneration(db!,uid,authorizedUid,envelope,expectedRevision,cloudDeviceId(),chunkedCloudEnabled);
}

const pruning=new Set<string>();
/** Optional maintenance after a confirmed upload. */
export async function cloudPrune(uid:string,key:CryptoKey,salt:string,isAllowed:()=>boolean):Promise<void> {
  if(!db || !isAllowed() || cloudUid()!==uid || pruning.has(uid))return;
  pruning.add(uid);
  const marker='parola.cloud-retention-v1:'+uid;
  try {
    if(Date.now()-Number(localStorage.getItem(marker)||0)<86400000)return;
    const owner=()=>isAllowed()?cloudUid():null;
    const mode=await cloudAccountFormat(uid);
    if(mode==='read-only')return;
    if(mode==='chunked') {
      if(!app || import.meta.env.VITE_DELETE_ACCOUNT_BACKEND!=='functions')return;
      const cleanup=httpsCallable(getFunctions(app,'europe-west3'),'cleanupOwnChunkStaging');
      try {await cleanup({uid});}catch {/* Maintenance failures never invalidate a backup. */}
      if(owner()!==uid)return;
      const plan=await planChunkPrune(db,uid,owner,key,salt);
      if(plan && owner()===uid) {
        const prune=httpsCallable(getFunctions(app,'europe-west3'),'pruneOwnChunkGeneration');
        await prune(plan);
        return; // More candidates may remain. Do not mark the whole pass complete.
      }
    } else if(await pruneEncryptedGenerations(db,uid,owner,key,salt)>0)return;
    if(isAllowed() && cloudUid()===uid)localStorage.setItem(marker,String(Date.now()));
  } catch {/* Maintenance must never invalidate the confirmed backup. */}
  finally {pruning.delete(uid);}
}

export async function cloudDownload(expectedUid:string): Promise<EncryptedEnvelope | null> {
  await auth?.authStateReady();
  const uid = requireCloudUser();
  if(uid!==expectedUid)throw new Error('ACCOUNT_CHANGED');
  if(chunkedCloudEnabled)return downloadChunked(db!,uid,cloudUid);
  const snapshot = await getDocFromServer(doc(db!, 'vaults', uid));
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  if (!snapshot.exists()) return null;
  const envelope = snapshot.data().envelope as EncryptedEnvelope;
  if (!envelope || envelope.v !== 1 || typeof envelope.ciphertext !== 'string') throw new Error('Ungültige Cloud-Daten.');
  return envelope;
}

export type CloudHistoryEntry={id:string;envelope:EncryptedEnvelope|null;createdAt:number;nextCursor?:string};
export async function cloudGenerations(expectedUid:string):Promise<CloudHistoryEntry[]> {
  await auth?.authStateReady();
  const uid=requireCloudUser();
  if(uid!==expectedUid) throw new Error('ACCOUNT_CHANGED');
  const result=await getDocsFromServer(query(collection(db!,'vaults',uid,'generations'),orderBy('updatedAt','desc'),limit(30)));
  const page=chunkedCloudEnabled?await listChunkMetadataPage(db!,uid,cloudUid):null;
  const chunks=page?.entries??[];
  const legacy=chunkedCloudEnabled && !chunks.length?await getDocFromServer(doc(db!,'vaults',uid)):null;
  if(cloudUid()!==uid) throw new Error('ACCOUNT_CHANGED');
  const entries:CloudHistoryEntry[]=[
    ...chunks.map(c=>({id:'chunk:'+c.id,envelope:null,createdAt:c.createdAt})),...result.docs.map(d=>({id:d.id,envelope:d.data().envelope as EncryptedEnvelope,
    createdAt:d.data().updatedAt?.toMillis?.() ?? 0}))];
  if(legacy?.exists())entries.push({id:'legacy-root',envelope:legacy.data().envelope as EncryptedEnvelope,createdAt:legacy.data().updatedAt?.toMillis?.() ?? 0});
  if(page?.next && chunks.length)entries[chunks.length-1].nextCursor=page.next;
  return entries.filter((e,i)=>!e.envelope || entries.findIndex(x=>x.envelope?.nonce===e.envelope?.nonce && x.envelope?.updatedAt===e.envelope?.updatedAt)===i).slice(0,30);
}

export async function cloudChunkHistoryPage(uid:string,cursor:string):Promise<{entries:CloudHistoryEntry[];next:string|null}> {
  await auth?.authStateReady();
  if(!chunkedCloudEnabled || requireCloudUser()!==uid)throw new Error('ACCOUNT_CHANGED');
  const page=await listChunkMetadataPage(db!,uid,cloudUid,cursor);
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  return {entries:page.entries.map(x=>({id:'chunk:'+x.id,envelope:null,createdAt:x.createdAt})),next:page.next};
}

export async function loadCloudGeneration(uid:string,id:string):Promise<EncryptedEnvelope> {
  await auth?.authStateReady();
  if(requireCloudUser()!==uid || !id.startsWith('chunk:'))throw new Error('ACCOUNT_CHANGED');
  const env=await downloadChunkGeneration(db!,uid,id.slice(6),cloudUid);
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  return env;
}

export function onCloudEmailChange(callback: (email: string | null, uid: string | null) => void): () => void {
  if (!auth) { callback(null,null); return () => {}; }
  return onAuthStateChanged(auth, user => callback(user?.email ?? null,user?.uid ?? null));
}

/** Deletes the signed-in user's Firebase account. Never touches the local encrypted vault.
 * While Functions cannot run on Spark, clients may delete only their own Firestore documents.
 * Accounts with server-assigned premium entitlements must wait for privileged server cleanup.
 */
export async function cloudDeleteAccount(accountPassword: string): Promise<void> {
  const user = auth?.currentUser;
  if (!user?.email || !db) throw new Error('Bitte zuerst bei Firebase anmelden.');
  if (accountPassword) {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, accountPassword));
  } else if (cloudHasGoogleProvider()) {
    await reauthenticateGoogleAccount(user);
  } else {
    throw new Error('Kontopasswort erforderlich.');
  }
  const uid = user.uid;

  // Chunk subcollections require trusted server-side cleanup. Never partially delete them.
  if(chunkedCloudEnabled && import.meta.env.VITE_DELETE_ACCOUNT_BACKEND !== 'functions')
    throw new Error('SERVER_CLEANUP_REQUIRED: Versionierte Sicherungen benötigen eine serverseitige Kontolöschung.');

  if (import.meta.env.VITE_DELETE_ACCOUNT_BACKEND === 'functions') {
    if (!app) throw new Error('Firebase fehlt.');
    const remove = httpsCallable<{ confirm: string }, { deleted: boolean }>(
      getFunctions(app, 'europe-west3'), 'deleteOwnAccount');
    const response = await remove({ confirm: 'DELETE' });
    if (!response.data.deleted) throw new Error('Kontolöschung nicht bestätigt.');
    await signOut(auth!);
    return;
  }

  const entitlement = await getDocFromServer(doc(db, 'accessEntitlements', uid));
  if (entitlement.exists()) throw new Error('SERVER_CLEANUP_REQUIRED: Premium-Berechtigung vorhanden.');
  // The account is deleted LAST, so a failed Firestore operation can be retried
  // with the existing Firebase credentials. All documents are scoped to this UID.
  // Firestore does not delete subcollections with their parent.
  const generations=await getDocsFromServer(collection(db,'vaults',uid,'generations'));
  for(const generation of generations.docs) await deleteDoc(generation.ref);
  await deleteDoc(doc(db, 'vaults', uid));

  await deleteUser(user);
  await signOut(auth!);
}
