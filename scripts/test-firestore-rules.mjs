import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
const env = await initializeTestEnvironment({ projectId: 'demo-parola-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const envelope = () => ({v:1,iterations:600000,salt:'A'.repeat(24),nonce:'B'.repeat(16),ciphertext:'C'.repeat(128),updatedAt:Date.now()});
const owner = env.authenticatedContext('owner').firestore();
const stranger = env.authenticatedContext('stranger').firestore();
const anon = env.unauthenticatedContext().firestore();
const vaultOwner = doc(owner,'vaults','owner');
const generation = doc(owner,'vaults','owner','generations','test');
try {
const {createServer}=await import('vite');
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try {
  const {uploadEncryptedGeneration}=await vite.ssrLoadModule('/src/cloudGenerations.ts');
  const backupDb=env.authenticatedContext('backup-owner').firestore();
  const first=envelope(),second={...envelope(),nonce:'D'.repeat(16)};
  const rev=e=>e.nonce+':'+e.updatedAt;
  await uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',first,null);
  await uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',first,null);
  await uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',second,rev(first));
  await import('node:assert/strict').then(({default:a})=>a.rejects(
    uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',envelope(),rev(first)),/CLOUD_CONFLICT/));
  await import('node:assert/strict').then(({default:a})=>a.rejects(
    uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'other-owner',envelope(),rev(second)),/ACCOUNT_CHANGED/));
  const {collection,getDocs}=await import('firebase/firestore');
  const generations=await getDocs(collection(backupDb,'vaults','backup-owner','generations'));
  if(generations.size!==2)throw Error('Unexpected generation count');
} finally {await vite.close();}

await assertFails(getDoc(doc(anon,'vaults','owner')));
await assertSucceeds(setDoc(vaultOwner,{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertSucceeds(getDoc(vaultOwner));
await assertFails(getDoc(doc(stranger,'vaults','owner')));
await assertFails(setDoc(doc(stranger,'vaults','owner'),{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertFails(deleteDoc(doc(stranger,'vaults','owner')));
await assertFails(setDoc(vaultOwner,{envelope:envelope(),updatedAt:serverTimestamp(),password:'cleartext'}));
await assertFails(setDoc(vaultOwner,{envelope:{...envelope(),ciphertext:9},updatedAt:serverTimestamp()}));
await assertFails(setDoc(vaultOwner,{envelope:{...envelope(),ciphertext:'X'.repeat(900001)},updatedAt:serverTimestamp()}));
await assertFails(setDoc(doc(owner,'accessEntitlements','owner'),{tier:'pro'}));
await assertFails(getDoc(doc(owner,'redeemCodes','test')));
await assertFails(getDoc(doc(owner,'redemptionAttempts','owner')));
await assertFails(setDoc(vaultOwner,{envelope:{...envelope(),nonce:'short'},updatedAt:serverTimestamp()}));
await assertFails(setDoc(vaultOwner,{envelope:envelope(),updatedAt:new Date(0)}));
await assertSucceeds(setDoc(generation,{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertSucceeds(getDoc(generation));
await assertFails(getDoc(doc(stranger,'vaults','owner','generations','test')));
await assertFails(setDoc(generation,{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertFails(deleteDoc(doc(stranger,'vaults','owner','generations','test')));
await assertSucceeds(deleteDoc(generation));
await assertFails(deleteDoc(doc(stranger, 'redemptionAttempts', 'owner')));
await assertFails(deleteDoc(doc(owner, 'redemptionAttempts', 'owner')));
await assertFails(getDoc(doc(owner, 'playPurchases', 'fakehash')));
await assertFails(setDoc(doc(owner, 'playPurchases', 'fakehash'), { uid: 'owner' }));
await assertFails(getDoc(doc(owner, 'playTokensByUser', 'owner')));
await assertFails(setDoc(doc(owner, 'playTokensByUser', 'owner'), { purchaseToken: 'forged' }));
await assertSucceeds(deleteDoc(vaultOwner));
console.log('PASS: 21 Firestore security rule assertions');
} finally { await env.cleanup(); }
