import { getAuth, getIdTokenResult } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { cloudConfigured } from './cloud';
import { getApp, getApps } from 'firebase/app';

export type AccessEntitlement = { tier: 'pro'; source: 'admin_gift' | 'google_play'; expiresAt: { toMillis: () => number } | null };

function firebase() {
  if (!cloudConfigured || getApps().length === 0) throw new Error('Firebase ist noch nicht konfiguriert.');
  return getApp();
}

export type LicenseStatus={active:boolean;lifetime:boolean;expiresAt:number|null;source?:string;cached?:boolean};
const inactive=():LicenseStatus=>({active:false,lifetime:false,expiresAt:null});
const CACHE_KEY='parola-verified-license-v1';
const MAX_OFFLINE_MS=7*24*60*60*1000;
let memory:{uid:string;verifiedAt:number;grant:LicenseStatus}|null=null;
export function validCachedGrant(value:unknown,uid:string,now=Date.now()):LicenseStatus|null{
 if(!value||typeof value!=='object')return null;
 const c=value as NonNullable<typeof memory>;
 if(c.uid!==uid||!Number.isFinite(c.verifiedAt)||c.verifiedAt>now||now-c.verifiedAt>MAX_OFFLINE_MS)return null;
 const g=c.grant;
 if(!g||g.active!==true||!['admin_gift','google_play'].includes(g.source??'')||
    (g.expiresAt!==null&&(!Number.isFinite(g.expiresAt)||g.expiresAt<=now))||
    g.lifetime!==(g.expiresAt===null))return null;
 return {...g,cached:true};
}
export async function cachedLicense(uid:string):Promise<LicenseStatus|null>{
 if(!uid)return null;
 if(memory?.uid===uid)return validCachedGrant(memory,uid);
 if(!Capacitor.isNativePlatform())return null;
 try{const raw=await SecureStorage.getItem(CACHE_KEY);return raw?validCachedGrant(JSON.parse(raw),uid):null;}catch{return null;}
}
export async function clearLicenseCache():Promise<void>{
 memory=null;
 if(Capacitor.isNativePlatform())try{await SecureStorage.removeItem(CACHE_KEY);}catch{/* missing */}
}
export async function lookupLicense(): Promise<LicenseStatus> {
  const app = firebase(),auth=getAuth(app);
  await auth.authStateReady();
  const uid = auth.currentUser?.uid;
  if (!uid) return inactive();
  const docRef = doc(getFirestore(app), 'accessEntitlements', uid);
  try{
    const snapshot=await getDocFromServer(docRef);
    if(auth.currentUser?.uid!==uid)throw new Error('ACCOUNT_CHANGED');
    const grant=snapshot.exists()?snapshot.data() as AccessEntitlement:null;
    const expiresAt=grant?.expiresAt?.toMillis?.()??null;
    const active=grant?.tier==='pro'&&(!expiresAt||expiresAt>Date.now());
    const result:LicenseStatus=active?{active:true,lifetime:!expiresAt,expiresAt,source:grant?.source}:inactive();
    if(result.active){
      memory={uid,verifiedAt:Date.now(),grant:result};
      if(Capacitor.isNativePlatform())try{await SecureStorage.setItem(CACHE_KEY,JSON.stringify(memory));}catch{/* memory remains */}
    } else await clearLicenseCache();
    if(auth.currentUser?.uid!==uid)throw new Error('ACCOUNT_CHANGED');
    return result;
  }catch(e){
    if(auth.currentUser?.uid!==uid)throw new Error('ACCOUNT_CHANGED');
    const code=(e as {code?:string})?.code;
    if(code==='permission-denied'||code==='unauthenticated'){await clearLicenseCache();throw e;}
    if(['unavailable','deadline-exceeded','network-request-failed'].includes(code??'')){
      const cached=await cachedLicense(uid);if(cached&&auth.currentUser?.uid===uid)return cached;
    }
    throw e;
  }
}

export async function redeemGiftCode(code: string): Promise<{ active: boolean; lifetime: boolean; expiresAt: number | null }> {
  const callable = httpsCallable<{ code: string }, { active: boolean; lifetime: boolean; expiresAt: number | null }>(getFunctions(firebase(), 'europe-west3'), 'redeemGiftCode');
  return (await callable({ code })).data;
}

export async function isAdmin(): Promise<boolean> {
  const user = getAuth(firebase()).currentUser;
  return user ? (await getIdTokenResult(user, true)).claims.passmanagerAdmin === true : false;
}

export async function adminCreateCodes(count: number, days: number): Promise<string[]> {
  if (!await isAdmin()) throw new Error('Keine Adminberechtigung.');
  const callable = httpsCallable<{ count: number; days: number }, { codes: string[] }>(getFunctions(firebase(), 'europe-west3'), 'adminCreateGiftCodes');
  return (await callable({ count, days })).data.codes;
}
