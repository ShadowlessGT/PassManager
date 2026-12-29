import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,deleteDoc,serverTimestamp,setLogLevel} from 'firebase/firestore';

const projectId='demo-parola-p016-compat';
if(process.env.GCLOUD_PROJECT!==projectId || process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8389')
  throw Error('Isolated compatibility emulator required');
setLogLevel('silent');
const original=readFileSync('tools/p016-production-audit-local/firestore.production.rules','utf8');
const candidate=readFileSync('firestore.rules','utf8');
for(const [label,rules] of [['production snapshot',original],['candidate',candidate]]) {
  const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8389,rules}});
  try {
    await env.clearFirestore();
    const db=env.authenticatedContext('synthetic-owner').firestore();
    const other=env.authenticatedContext('synthetic-other').firestore();
    const root=doc(db,'vaults','synthetic-owner');
    const envelope={v:1,iterations:600000,salt:'A'.repeat(24),nonce:'B'.repeat(16),ciphertext:'C'.repeat(100),updatedAt:1};
    await assertSucceeds(setDoc(root,{envelope,updatedAt:serverTimestamp()}));
    await assertSucceeds(getDoc(root));
    await assertFails(getDoc(doc(other,'vaults','synthetic-owner')));
    await assertSucceeds(setDoc(root,{envelope:{...envelope,nonce:'D'.repeat(16),updatedAt:2},updatedAt:serverTimestamp()}));
    if(label==='candidate') {
      const next={...envelope,nonce:'E'.repeat(16),updatedAt:3};
      const version={envelope:next,updatedAt:serverTimestamp(),vaultId:'synthetic-vault',revision:1,
        previousRevision:'D'.repeat(16)+':2',deviceId:'synthetic-device'};
      await assertSucceeds(setDoc(root,version));
      await assertFails(setDoc(root,{...version,revision:1}));
      await assertFails(setDoc(doc(db,'cloudFormatAccess','synthetic-owner'),{state:'enabled',revision:1}));
    }
    await assertSucceeds(deleteDoc(root));
    console.log('PASS synthetic legacy root compatibility:',label);
  } finally {await env.cleanup();}
}
