import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,GoogleAuthProvider,
  linkWithCredential,reauthenticateWithCredential,EmailAuthProvider,unlink,signOut,signInWithEmailAndPassword} from 'firebase/auth';
if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Isolated auth emulator required');
const app=initializeApp({apiKey:'synthetic',projectId:'demo-parola-p021',authDomain:'demo-parola-p021.firebaseapp.com'},'p021-auth');
try{
  const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  const email='p021-'+crypto.randomUUID()+'@example.test',password='synthetic-test-password';
  const {user}=await createUserWithEmailAndPassword(auth,email,password),uid=user.uid;
  const google=GoogleAuthProvider.credential(JSON.stringify({sub:crypto.randomUUID(),email,email_verified:true}));
  await linkWithCredential(user,google);
  assert.equal(auth.currentUser.uid,uid);
  assert.deepEqual(user.providerData.map(p=>p.providerId).sort(),['google.com','password']);
  await reauthenticateWithCredential(user,EmailAuthProvider.credential(email,password));
  await unlink(user,'google.com');
  await signOut(auth);
  assert.equal((await signInWithEmailAndPassword(auth,email,password)).user.uid,uid);
  console.log('P021_AUTH_LINK_OK');
}finally{await deleteApp(app);}
