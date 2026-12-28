import {initializeApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,browserPopupRedirectResolver,signInWithEmailAndPassword,signInWithPopup,GoogleAuthProvider,signOut,onAuthStateChanged} from 'firebase/auth';
import {initializeFirestore,memoryLocalCache,doc,getDocFromServer,collection,getDocsFromServer,query,orderBy,limit} from 'firebase/firestore';
import type {EncryptedEnvelope} from './crypto';
const config={apiKey:import.meta.env.VITE_FIREBASE_API_KEY,authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID,appId:import.meta.env.VITE_FIREBASE_APP_ID};
export const configured=Object.values(config).every(Boolean);
const app=configured?initializeApp(config,'parola-recovery'):null;
const auth=app?initializeAuth(app,{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver}):null;
const db=app?initializeFirestore(app,{localCache:memoryLocalCache()}):null;
export const uid=()=>auth?.currentUser?.uid??null;
export const observe=(fn:(id:string|null)=>void)=>auth?onAuthStateChanged(auth,u=>fn(u?.uid??null)):(fn(null),()=>{});
export async function login(email:string,password:string){if(!auth)throw Error();await signInWithEmailAndPassword(auth,email,password);}
export async function google(){if(!auth)throw Error();await signInWithPopup(auth,new GoogleAuthProvider());}
export async function logout(){if(auth)await signOut(auth);}
export async function download(owner:string):Promise<EncryptedEnvelope|null>{if(!db||uid()!==owner)throw Error();const s=await getDocFromServer(doc(db,'vaults',owner));if(uid()!==owner)throw Error();return s.exists()?s.data().envelope as EncryptedEnvelope:null;}
export async function generations(owner:string):Promise<{createdAt:number;envelope:EncryptedEnvelope}[]> {
 if(!db||uid()!==owner)throw Error();
 const result=await getDocsFromServer(query(collection(db,'vaults',owner,'generations'),orderBy('updatedAt','desc'),limit(30)));
 if(uid()!==owner)throw Error();
 return result.docs.map(d=>({createdAt:d.data().updatedAt?.toMillis?.()??0,envelope:d.data().envelope as EncryptedEnvelope}));
}
export async function metadata(owner:string):Promise<{uid:string;updatedAt:number;exists:boolean;generations:number}> {
 if(!db||uid()!==owner)throw Error();
 const current=await getDocFromServer(doc(db,'vaults',owner));
 const older=await getDocsFromServer(query(collection(db,'vaults',owner,'generations'),orderBy('updatedAt','desc'),limit(30)));
 if(uid()!==owner)throw Error();
 return {uid:owner,exists:current.exists(),updatedAt:current.data()?.updatedAt?.toMillis?.()??0,generations:older.size};
}
