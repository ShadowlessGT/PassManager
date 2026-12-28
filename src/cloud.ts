import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, EmailAuthProvider, GoogleAuthProvider, signInWithCredential, signInWithPopup, reauthenticateWithCredential, reauthenticateWithPopup, deleteUser } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { getFirestore, doc, getDocFromServer, runTransaction, serverTimestamp, deleteDoc, collection, getDocsFromServer, query, orderBy, limit } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { EncryptedEnvelope } from './crypto';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const cloudConfigured = Object.values(firebaseConfig).every(Boolean);
const app = cloudConfigured ? (getApps().length ? getApp() : initializeApp(firebaseConfig)) : null;
const auth = app ? (typeof window==='undefined'?getAuth(app):initializeAuth(app, { persistence:[indexedDBLocalPersistence,browserLocalPersistence], popupRedirectResolver:browserPopupRedirectResolver })) : null;
const db = app ? getFirestore(app) : null;

export function cloudUid(): string | null { return auth?.currentUser?.uid ?? null; }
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

export async function cloudSignOut(): Promise<void> {
  if (auth) await signOut(auth);
}

function requireCloudUser(): string {
  if (!auth?.currentUser || !db) throw new Error('Bitte zuerst bei Firebase anmelden.');
  return auth.currentUser.uid;
}

export async function cloudUpload(envelope: EncryptedEnvelope, expectedRevision: string | null, expectedUid:string): Promise<void> {
  await auth?.authStateReady();
  const uid = requireCloudUser();
  if(uid!==expectedUid)throw new Error('ACCOUNT_CHANGED');
  if (envelope.ciphertext.length >= 900000) throw new Error('CLOUD_TOO_LARGE');
  const ref = doc(db!, 'vaults', uid);
  await runTransaction(db!, async transaction => {
    if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
    const saved = await transaction.get(ref);
    const current = saved.exists() ? saved.data().envelope as EncryptedEnvelope : null;
    const revision = current ? current.nonce + ':' + current.updatedAt : null;
    if (revision !== expectedRevision) throw new Error('CLOUD_CONFLICT');
    if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
    if (current) {
      // Preserve the prior encrypted envelope in the same transaction.
      const generation = doc(collection(ref, 'generations'), crypto.randomUUID());
      transaction.set(generation, {envelope:current, updatedAt:serverTimestamp()});
    }
    transaction.set(ref, { envelope, updatedAt: serverTimestamp() });
  });
}

export async function cloudDownload(expectedUid:string): Promise<EncryptedEnvelope | null> {
  await auth?.authStateReady();
  const uid = requireCloudUser();
  if(uid!==expectedUid)throw new Error('ACCOUNT_CHANGED');
  const snapshot = await getDocFromServer(doc(db!, 'vaults', uid));
  if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
  if (!snapshot.exists()) return null;
  const envelope = snapshot.data().envelope as EncryptedEnvelope;
  if (!envelope || envelope.v !== 1 || typeof envelope.ciphertext !== 'string') throw new Error('Ungültige Cloud-Daten.');
  return envelope;
}

export async function cloudGenerations(expectedUid:string):Promise<{id:string; envelope:EncryptedEnvelope; createdAt:number}[]> {
  await auth?.authStateReady();
  const uid=requireCloudUser();
  if(uid!==expectedUid) throw new Error('ACCOUNT_CHANGED');
  const result=await getDocsFromServer(query(collection(db!,'vaults',uid,'generations'),orderBy('updatedAt','desc'),limit(30)));
  if(cloudUid()!==uid) throw new Error('ACCOUNT_CHANGED');
  return result.docs.map(d=>({id:d.id,envelope:d.data().envelope as EncryptedEnvelope,
    createdAt:d.data().updatedAt?.toMillis?.() ?? 0}));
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
