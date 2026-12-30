import type { EncryptedEnvelope } from './crypto';
import { snapshotDue } from './snapshotPolicy';
import {appendCloudJob,acknowledgeCloudJob,outboxJobs,type CloudOutbox} from './cloudOutbox';
import type {SealedObject} from './incrementalCrypto';

const DB_NAME = 'passmanager-vault-v1';
const STORE = 'encrypted';
const KEY = 'current';
const SNAPSHOT_PREFIX = 'snapshot:';

/** Critical changes require a durable IndexedDB commit before success is reported. */
function durableTransaction(db:IDBDatabase):IDBTransaction {
  const tx=db.transaction(STORE,'readwrite',{durability:'strict'});
  if(tx.durability!=='strict') {
    tx.abort();
    throw new Error('Dauerhafte Tresorspeicherung wird von diesem Browser nicht bestätigt.');
  }
  return tx;
}

class MissingVaultDatabase extends Error {}

function connect(allowCreate=false): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    let missing=false;
    request.onupgradeneeded = () => {
      if (!allowCreate) { missing=true; request.transaction?.abort(); return; }
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Tresorspeicher ist durch einen anderen Prozess blockiert.'));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(missing ? new MissingVaultDatabase() : request.error);
  });
}

async function transaction<T>(mode: IDBTransactionMode, callback: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await connect();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = callback(tx.objectStore(STORE));
      let value: T;
      request.onsuccess = () => { value = request.result; };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function readLocalVault(): Promise<EncryptedEnvelope | null> {
  try { return (await transaction('readonly', store => store.get(KEY))) ?? null; }
  catch (e) { if (e instanceof MissingVaultDatabase) return null; throw e; }
}

type GenerationMetadata = {
  vaultId:string; generationId:string; revision:number; previousId:string|null;
  createdAt:number; format:'parola-encrypted-v1'; sha256:string;
};
const ACTIVE_META='vault-meta:active';
async function envelopeDigest(envelope:EncryptedEnvelope):Promise<string> {
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(envelope)));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
function generationMetadata(sha256:string,previous?:GenerationMetadata):GenerationMetadata {
  return {vaultId:previous?.vaultId??crypto.randomUUID(),generationId:crypto.randomUUID(),
    revision:(previous?.revision??0)+1,previousId:previous?.generationId??null,
    createdAt:Date.now(),format:'parola-encrypted-v1',sha256};
}

export type PendingCloudBackup = { uid:string; envelope:EncryptedEnvelope; expectedRevision:string|null; count:number; sourceNonce?:string; latestSourceNonce?:string };
type RemovalUpdate={uid:string;entries:string[];categories:string[];presentEntries:string[];presentCategories:string[]};
export async function writeLocalVault(envelope: EncryptedEnvelope, expected?: EncryptedEnvelope, pending?:PendingCloudBackup,removal?:RemovalUpdate): Promise<void> {
  if (!expected) throw new Error('Expected vault revision required.');
  const digest=await envelopeDigest(envelope);
  const expectedDigest=await envelopeDigest(expected);
  const db = await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=durableTransaction(db), store=tx.objectStore(STORE);
      const request=store.get(KEY);
      let conflict=false;
      let failure:unknown;
      request.onsuccess=()=>{
        const current=request.result as EncryptedEnvelope|undefined;
        if (!current || current.salt!==expected.salt || current.nonce!==expected.nonce ||
            current.ciphertext!==expected.ciphertext) {
          conflict=true; tx.abort(); return;
        }
        const metadata=store.get(ACTIVE_META);
        metadata.onsuccess=()=>{
          const old=metadata.result as GenerationMetadata|undefined;
          if(old && (old.format!=='parola-encrypted-v1' || !Number.isSafeInteger(old.revision) || old.revision<1 ||
            !old.vaultId || !old.generationId || old.sha256!==expectedDigest)) {conflict=true;tx.abort();return;}
          const commit=()=>{
            const next=generationMetadata(digest,old);
            if(!old)store.put(current,'recovery:'+crypto.randomUUID());
            store.put(envelope,'generation:'+next.generationId);
            store.put(next,'vault-meta:generation:'+next.generationId);
            store.put(next,ACTIVE_META);
            store.put(envelope,KEY);
          };
          const commitWithOutbox=()=>{
            const commitWithRemovals=()=>{
              if(!removal){commit();return;}
              const key='incremental-removals:'+removal.uid,request=store.get(key);
              request.onsuccess=()=>{
                const old=request.result as {entries:string[];categories:string[]}|undefined;
                const merge=(prior:string[],added:string[],present:string[])=>[...new Set([...prior,...added])].filter(id=>!present.includes(id));
                store.put({entries:merge(old?.entries??[],removal.entries,removal.presentEntries),
                  categories:merge(old?.categories??[],removal.categories,removal.presentCategories)},key);commit();
              };
            };
            if(!pending){commitWithRemovals();return;}
            const outbox=store.get('cloud-outbox:'+pending.uid);
            outbox.onsuccess=()=>{
              try {store.put(appendCloudJob(outbox.result,pending),'cloud-outbox:'+pending.uid);commitWithRemovals();}
              catch (error) {failure=error instanceof Error && error.message==='CLOUD_OUTBOX_FULL'
                ?new Error('Cloud-Warteschlange voll. Bitte Verbindung herstellen und Sicherungen abschließen.')
                :error;tx.abort();}
            };
          };
          if(!old){commitWithOutbox();return;}
          if(!/^[a-f0-9-]{36}$/.test(old.generationId)){conflict=true;tx.abort();return;}
          const prior=store.get('generation:'+old.generationId);
          prior.onsuccess=()=>{
            if(prior.result && JSON.stringify(prior.result)!==JSON.stringify(current)){conflict=true;tx.abort();return;}
            if(!prior.result)store.add(current,'generation:'+old.generationId);
            commitWithOutbox();
          };
        };
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(failure ?? (conflict ? new Error('Tresor wurde auf einem anderen Gerät oder Fenster geändert.') : tx.error ?? new Error('Speichern abgebrochen.')));
      tx.onerror=()=>reject(tx.error ?? new Error('Speicherfehler.'));
    });
  } finally { db.close(); }
}

/** Only opaque IDs of explicitly removed objects are stored beside the encrypted vault. */
export async function readIncrementalRemovals(uid:string):Promise<{entries:string[];categories:string[]}> {
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(uid))throw new Error('SYNC_CONTEXT_INVALID');
  return (await transaction('readonly',s=>s.get('incremental-removals:'+uid)))??{entries:[],categories:[]};
}

/** Rotate atomically while retaining older encrypted generations for recovery. */
export async function replaceVaultAfterPasswordChange(envelope: EncryptedEnvelope, expected: EncryptedEnvelope, pending?:PendingCloudBackup): Promise<void> {
  // Old copies remain recoverable with their original password.
  await writeLocalVault(envelope,expected,pending);
}


const PRE_RESTORE_KEY = 'previous-before-cloud-restore';

/** A recovery copy is always encrypted and stays only on this device. */
export async function readPreviousLocalVault(): Promise<EncryptedEnvelope | null> {
  return (await transaction('readonly', store => store.get(PRE_RESTORE_KEY))) ?? null;
}

/** Atomically save the old vault before replacing it. */
async function swapEncryptedVault(candidate: EncryptedEnvelope,expected:EncryptedEnvelope|null): Promise<void> {
  const digest=await envelopeDigest(candidate);
  const previousDigest=expected?await envelopeDigest(expected):null;
  const db = await connect();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = durableTransaction(db);
      const store = tx.objectStore(STORE);
      const existing = store.get(KEY);
      existing.onsuccess = () => {
        const current=existing.result as EncryptedEnvelope|undefined;
        if((current?.salt??null)!==(expected?.salt??null) || (current?.nonce??null)!==(expected?.nonce??null) ||
          (current?.ciphertext??null)!==(expected?.ciphertext??null)){tx.abort();return;}
        // Preserve the previous fallback before replacing it. Snapshots may
        // use different passwords and remain available for read-only recovery.
        const previous = store.get(PRE_RESTORE_KEY);
        previous.onsuccess = () => {
          const meta=store.get(ACTIVE_META);
          meta.onsuccess=()=>{
            const old=meta.result as GenerationMetadata|undefined;
            const valid=old && old.format==='parola-encrypted-v1' && Number.isSafeInteger(old.revision) &&
              old.revision>0 && !!old.vaultId && /^[a-f0-9-]{36}$/.test(old.generationId) && old.sha256===previousDigest;
            if(old && !valid)store.put(old,'vault-meta:archive:'+crypto.randomUUID());
            const next=generationMetadata(digest,valid?old:undefined);
            if (previous.result) store.put(previous.result, 'recovery:' + crypto.randomUUID());
            if (existing.result) store.put(existing.result, PRE_RESTORE_KEY);
            store.put(candidate,'generation:'+next.generationId);
            store.put(next,'vault-meta:generation:'+next.generationId);
            store.put(next,ACTIVE_META);
            store.put(candidate, KEY);
          };
        };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Tresor konnte nicht gespeichert werden.'));
      tx.onabort = () => reject(tx.error ?? new Error('Tresorwechsel abgebrochen.'));
    });
  } finally {
    db.close();
  }
}

export async function replaceVaultWithVerifiedCloudCopy(candidate: EncryptedEnvelope,expected?:EncryptedEnvelope|null): Promise<void> {
  // Must be called only AFTER successfully decrypting and validating the candidate.
  await swapEncryptedVault(candidate,expected===undefined?await readLocalVault():expected);
}

export async function restorePreviousLocalVault(expected?:EncryptedEnvelope|null): Promise<boolean> {
  const previous = await readPreviousLocalVault();
  if (!previous) return false;
  await swapEncryptedVault(previous,expected===undefined?await readLocalVault():expected);
  return true;
}

export type LocalSnapshot = { id: string; createdAt: number };

/** Stores only previously AES-GCM encrypted envelopes in IndexedDB.
 * These are on-device recovery points, NOT uninstall/device-loss backups.
 */
export async function listLocalSnapshots(): Promise<LocalSnapshot[]> {
  const keys = await transaction('readonly', store => store.getAllKeys());
  return keys.filter((key): key is string => typeof key === 'string' &&
    /^snapshot:[0-9]{13}$/.test(key))
    .map(id => ({id,createdAt:Number(id.slice(SNAPSHOT_PREFIX.length))}))
    .sort((a,b)=>b.createdAt-a.createdAt);
}

export async function readLocalSnapshot(id: string): Promise<EncryptedEnvelope | null> {
  if (!/^snapshot:[0-9]{13}$/.test(id)) throw new Error('Ungültige Sicherungskennung.');
  return (await transaction('readonly',store=>store.get(id))) ?? null;
}

export async function saveLocalSnapshot(envelope: EncryptedEnvelope, _maxCount: number, intervalMs: number, now=Date.now()): Promise<boolean> {
  if (!envelope || envelope.v !== 1 || !envelope.ciphertext || !envelope.salt) throw new Error('Verschlüsselte Sicherung ungültig.');
  const existing = await listLocalSnapshots();
  if (!snapshotDue(existing[0]?.createdAt ?? null,now,intervalMs)) return false;
  const id = SNAPSHOT_PREFIX + now;
  const db = await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx = durableTransaction(db);
      const store = tx.objectStore(STORE);
      // This transaction must not recreate snapshots of an obsolete master key
      // after a concurrent password rotation or vault restore.
      const live=store.get(KEY);
      live.onsuccess=()=>{
        const current=live.result as EncryptedEnvelope | undefined;
        if (!current || current.salt!==envelope.salt ||
            current.nonce!==envelope.nonce || current.ciphertext!==envelope.ciphertext) {
          tx.abort();
          return;
        }
        store.put(envelope,id);
        // Preserve historical recovery points until a verified retention policy exists.
      };
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error ?? new Error('Sicherung fehlgeschlagen.'));
      tx.onabort=()=>reject(tx.error ?? new Error('Sicherung abgebrochen.'));
    });
  } finally {db.close();}
  return true;
}

/** Never overwrite an existing vault or create over recovery copies. */
export async function createLocalVault(envelope: EncryptedEnvelope): Promise<void> {
  const metadata=generationMetadata(await envelopeDigest(envelope));
  const db = await connect(true);
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=durableTransaction(db);
      const store=tx.objectStore(STORE);
      const count=store.count();
      count.onsuccess=()=>{if(count.result!==0){tx.abort();return;}
        store.add(envelope,'generation:'+metadata.generationId);
        store.add(metadata,'vault-meta:generation:'+metadata.generationId);
        store.add(metadata,ACTIVE_META);
        store.add(envelope,KEY);};
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??new Error('Existing recovery data: creation blocked'));
      tx.onerror=()=>reject(tx.error??new Error('Storage failure'));
    });
  } finally {db.close();}
}

/** Explicitly start an import vault while retaining every prior record. */
export async function createSeparateImportVault(envelope:EncryptedEnvelope, expected:EncryptedEnvelope|null):Promise<void> {
  const metadata=generationMetadata(await envelopeDigest(envelope));
  const archiveId=crypto.randomUUID();
  const db=await connect(true);
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=durableTransaction(db), store=tx.objectStore(STORE);
      const current=store.get(KEY), active=store.get(ACTIVE_META);
      active.onsuccess=()=>{
        if(JSON.stringify(current.result??null)!==JSON.stringify(expected)){tx.abort();return;}
        if(current.result!==undefined)store.add(current.result,'recovery:'+archiveId);
        if(active.result!==undefined)store.add(active.result,'vault-meta:archive:'+archiveId);
        store.add(envelope,'generation:'+metadata.generationId);
        store.add(metadata,'vault-meta:generation:'+metadata.generationId);
        store.put(metadata,ACTIVE_META);
        store.put(envelope,KEY);
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??new Error('Tresor wurde zwischenzeitlich geändert.'));
      tx.onerror=()=>reject(tx.error??new Error('Speicherfehler.'));
    });
  } finally {db.close();}
}
export async function inspectLocalVault(): Promise<'existing'|'fresh'|'recovery'|'corrupt'> {
  let db: IDBDatabase;
  try { db=await connect(); } catch(e) { if(e instanceof MissingVaultDatabase)return 'fresh'; throw e; }
  try {
    const state=await new Promise<'existing'|'fresh'|'recovery'|'corrupt'>((resolve,reject)=>{
      const tx=db.transaction(STORE,'readonly'), store=tx.objectStore(STORE);
      const keys=store.getAllKeys(), current=store.get(KEY);
      tx.oncomplete=()=>{
        const value=current.result;
        if (value !== undefined) {
          const ok=value && value.v===1 && value.iterations===600000 &&
            typeof value.salt==='string' && typeof value.nonce==='string' &&
            typeof value.ciphertext==='string' && value.ciphertext.length>=20;
          resolve(ok?'existing':'corrupt');
        } else resolve(keys.result.length ? 'recovery' : 'fresh');
      };
      tx.onerror=()=>reject(tx.error ?? new Error('Speicher nicht lesbar.'));
      tx.onabort=()=>reject(tx.error ?? new Error('Speicherzugriff abgebrochen.'));
    });
    if(state!=='existing')return state;
    const metadata=await transaction('readonly',store=>store.get(ACTIVE_META)) as GenerationMetadata|undefined;
    if(!metadata)return state; // Legacy IndexedDB vault.
    const current=await readLocalVault();
    if(!current || metadata.format!=='parola-encrypted-v1' || !Number.isSafeInteger(metadata.revision) ||
       metadata.revision<1 || !metadata.vaultId || !metadata.generationId ||
       metadata.sha256!==await envelopeDigest(current))return 'corrupt';
    return state;
  } finally { db.close(); }
}
export async function listRecoveryCopies(): Promise<string[]> {
  return (await transaction('readonly',store=>store.getAllKeys()))
    .filter((key):key is string=>typeof key==='string' && /^recovery:[a-f0-9-]{36}$/.test(key));
}
export async function readRecoveryCopy(id:string):Promise<EncryptedEnvelope|null> {
  if(!/^recovery:[a-f0-9-]{36}$/.test(id)) throw new Error('Ungültige Kennung.');
  return (await transaction('readonly',store=>store.get(id))) ?? null;
}

/** The encrypted outbox shares the local commit transaction. No plaintext is queued. */
export async function readPendingCloud(uid:string):Promise<PendingCloudBackup|null> {
  try {
    const value=await transaction('readonly',s=>s.get('cloud-outbox:'+uid)) as CloudOutbox|PendingCloudBackup|undefined;
    const jobs=outboxJobs(value);
    if(!jobs.length)return null;
    if(jobs.some(j=>j.uid!==uid))throw new Error('CLOUD_OUTBOX_INVALID');
    return jobs.length>1?{...jobs[0],latestSourceNonce:jobs[jobs.length-1].sourceNonce}:jobs[0];
  }
  catch(e) { if(e instanceof MissingVaultDatabase)return null; throw e; }
}
/** Queue an explicit initial backup only if it still matches the active local revision. */
export async function queuePendingCloud(pending:PendingCloudBackup):Promise<void> {
  if(!pending.sourceNonce)throw new Error('Lokale Revision fehlt.');
  const db=await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=durableTransaction(db),store=tx.objectStore(STORE),current=store.get(KEY);
      current.onsuccess=()=>{if(current.result?.nonce!==pending.sourceNonce){tx.abort();return;}
        const key='cloud-outbox:'+pending.uid,existing=store.get(key);
        existing.onsuccess=()=>{try {store.put(appendCloudJob(existing.result,pending),key);}catch{tx.abort();}};
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??new Error('Lokaler Tresor wurde geändert.'));
      tx.onerror=()=>reject(tx.error??new Error('Warteschlange nicht gespeichert.'));
    });
  } finally {db.close();}
}
export async function acknowledgePendingCloud(sent:PendingCloudBackup, revision:string):Promise<void> {
  const db=await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=durableTransaction(db), store=tx.objectStore(STORE);
      const key='cloud-outbox:'+sent.uid, request=store.get(key);
      request.onsuccess=()=>{
        try {
          const next=acknowledgeCloudJob(request.result,sent,revision);
          if(next)store.put(next,key);else store.delete(key);
        }catch{tx.abort();}
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??new Error('Outbox update failed'));
      tx.onerror=()=>reject(tx.error??new Error('Outbox update failed'));
    });
  } finally {db.close();}
}

/** Opaque encrypted sync state. Its revision is compared inside the durable transaction.
 * A missing state is never interpreted as permission to replace a cloud vault. */
export async function readIncrementalState(uid:string,vaultId:string):Promise<SealedObject|null> {
  if(![uid,vaultId].every(x=>/^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw new Error('SYNC_CONTEXT_INVALID');
  return (await transaction('readonly',s=>s.get(`incremental-state:${uid}:${vaultId}`)))??null;
}
export async function getOrCreateIncrementalDeviceKey(uid:string,deviceId:string):Promise<CryptoKeyPair> {
  if(![uid,deviceId].every(x=>/^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw Error('DEVICE_CONTEXT');
  const name=`incremental-device-key:${uid}:${deviceId}`;
  const existing=await transaction('readonly',s=>s.get(name)) as CryptoKeyPair|undefined;
  if(existing)return existing;
  const generated=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']) as CryptoKeyPair;
  const db=await connect();
  try{return await new Promise<CryptoKeyPair>((resolve,reject)=>{
    const tx=durableTransaction(db),store=tx.objectStore(STORE),request=store.get(name);let result:CryptoKeyPair;
    request.onsuccess=()=>{result=request.result??generated;if(!request.result)store.put(generated,name);};
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error??Error('DEVICE_STORAGE'));tx.onerror=()=>reject(tx.error??Error('DEVICE_STORAGE'));
  });}finally{db.close();}
}
export async function writeIncrementalState(uid:string,vaultId:string,state:SealedObject,expected:string|null):Promise<void> {
  if(![uid,vaultId].every(x=>/^[a-zA-Z0-9_-]{1,128}$/.test(x)) || state.context.uid!==uid || state.context.vaultId!==vaultId ||
    state.context.kind!=='manifest' || state.context.objectId!=='local-state')throw new Error('SYNC_CONTEXT_INVALID');
  const db=await connect();
  try {await new Promise<void>((resolve,reject)=>{
    const tx=durableTransaction(db),store=tx.objectStore(STORE),key=`incremental-state:${uid}:${vaultId}`,r=store.get(key);
    r.onsuccess=()=>{if((r.result?.context?.revision??null)!==expected){tx.abort();return;}store.put(state,key);};
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??new Error('SYNC_LOCAL_CONFLICT'));
    tx.onerror=()=>reject(tx.error??new Error('SYNC_LOCAL_WRITE_FAILED'));
  });}finally{db.close();}
}

export async function listStoredGenerations():Promise<string[]> {
  return (await transaction('readonly',store=>store.getAllKeys()))
    .filter((key):key is string=>typeof key==='string' && /^generation:[a-f0-9-]{36}$/.test(key));
}
export async function readStoredGeneration(key:string):Promise<EncryptedEnvelope|null> {
  if(!/^generation:[a-f0-9-]{36}$/.test(key))throw new Error('Ungültige Generation.');
  return (await transaction('readonly',store=>store.get(key)))??null;
}

/** Delete only explicitly authenticated historical generations while retaining two protected copies. */
export async function pruneStoredGenerations(ids:string[],protectedIds:string[],salt:string):Promise<void> {
  const valid=(id:string)=>/^(generation|recovery):[a-f0-9-]{36}$/.test(id);
  if(protectedIds.length<2 || new Set(protectedIds).size<2 || !protectedIds.every(valid) ||
    !ids.every(valid) || ids.some(id=>protectedIds.includes(id)))throw new Error('Ungültige Aufbewahrungsprüfung.');
  const db=await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=durableTransaction(db),store=tx.objectStore(STORE);
      const active=store.get(KEY),meta=store.get(ACTIVE_META);
      const protectedReads=protectedIds.map(id=>store.get(id));
      protectedReads[protectedReads.length-1].onsuccess=()=>{
        if(active.result?.salt!==salt || !meta.result || protectedReads.some(r=>!r.result || r.result.salt!==salt) ||
          new Set(protectedReads.map(r=>r.result?.nonce)).size<2) {tx.abort();return;}
        const activeId='generation:'+((meta.result as GenerationMetadata).generationId);
        if(ids.includes(activeId)){tx.abort();return;}
        for(const id of ids)store.delete(id);
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??new Error('Aufbewahrung abgebrochen.'));
      tx.onerror=()=>reject(tx.error??new Error('Aufbewahrungsfehler.'));
    });
  } finally {db.close();}
}
