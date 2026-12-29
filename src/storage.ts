import type { EncryptedEnvelope } from './crypto';
import { snapshotDue } from './snapshotPolicy';

const DB_NAME = 'passmanager-vault-v1';
const STORE = 'encrypted';
const KEY = 'current';
const SNAPSHOT_PREFIX = 'snapshot:';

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

export type PendingCloudBackup = { uid:string; envelope:EncryptedEnvelope; expectedRevision:string|null; count:number; sourceNonce?:string };
export async function writeLocalVault(envelope: EncryptedEnvelope, expected?: EncryptedEnvelope, pending?:PendingCloudBackup): Promise<void> {
  if (!expected) throw new Error('Expected vault revision required.');
  const digest=await envelopeDigest(envelope);
  const expectedDigest=await envelopeDigest(expected);
  const db = await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'), store=tx.objectStore(STORE);
      const request=store.get(KEY);
      let conflict=false;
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
            if (pending) store.put(pending,'cloud-outbox:'+pending.uid);
            store.put(envelope,KEY);
          };
          if(!old){commit();return;}
          if(!/^[a-f0-9-]{36}$/.test(old.generationId)){conflict=true;tx.abort();return;}
          const prior=store.get('generation:'+old.generationId);
          prior.onsuccess=()=>{
            if(prior.result && JSON.stringify(prior.result)!==JSON.stringify(current)){conflict=true;tx.abort();return;}
            if(!prior.result)store.add(current,'generation:'+old.generationId);
            commit();
          };
        };
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(conflict ? new Error('Tresor wurde auf einem anderen Gerät oder Fenster geändert.') : tx.error ?? new Error('Speichern abgebrochen.'));
      tx.onerror=()=>reject(tx.error ?? new Error('Speicherfehler.'));
    });
  } finally { db.close(); }
}

/** Rotate atomically while retaining older encrypted generations for recovery. */
export async function replaceVaultAfterPasswordChange(envelope: EncryptedEnvelope, expected: EncryptedEnvelope, pending?:PendingCloudBackup): Promise<void> {
  // Old copies remain recoverable with their original password.
  await writeLocalVault(envelope,expected,pending);
}

/** Local-only emergency deletion. Cloud backups are never touched. This cannot
 * securely erase physical flash blocks or remote/device backups.
 */
export async function clearLocalVault(): Promise<void> {
  const db = await connect();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.delete(KEY);
      store.delete(PRE_RESTORE_KEY);
      const old = store.getAllKeys();
      old.onsuccess = () => old.result.forEach(key => {
        if (typeof key === 'string' && (key.startsWith(SNAPSHOT_PREFIX) || key.startsWith('recovery:'))) store.delete(key);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Lokaler Tresor konnte nicht gelöscht werden.'));
      tx.onabort = () => reject(tx.error ?? new Error('Löschvorgang abgebrochen.'));
    });
  } finally { db.close(); }
}


const PRE_RESTORE_KEY = 'previous-before-cloud-restore';

/** A recovery copy is always encrypted and stays only on this device. */
export async function readPreviousLocalVault(): Promise<EncryptedEnvelope | null> {
  return (await transaction('readonly', store => store.get(PRE_RESTORE_KEY))) ?? null;
}

/** Atomically save the old vault before replacing it. */
async function swapEncryptedVault(candidate: EncryptedEnvelope): Promise<void> {
  const digest=await envelopeDigest(candidate);
  const db = await connect();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const existing = store.get(KEY);
      existing.onsuccess = () => {
        // Preserve the previous fallback before replacing it. Snapshots may
        // use different passwords and remain available for read-only recovery.
        const previous = store.get(PRE_RESTORE_KEY);
        previous.onsuccess = () => {
          const meta=store.get(ACTIVE_META);
          meta.onsuccess=()=>{
            const next=generationMetadata(digest,meta.result as GenerationMetadata|undefined);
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

export async function replaceVaultWithVerifiedCloudCopy(candidate: EncryptedEnvelope): Promise<void> {
  // Must be called only AFTER successfully decrypting and validating the candidate.
  await swapEncryptedVault(candidate);
}

export async function restorePreviousLocalVault(): Promise<boolean> {
  const previous = await readPreviousLocalVault();
  if (!previous) return false;
  await swapEncryptedVault(previous);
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
      const tx = db.transaction(STORE,'readwrite');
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
      const tx=db.transaction(STORE,'readwrite');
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
      const tx=db.transaction(STORE,'readwrite'), store=tx.objectStore(STORE);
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
  try { return (await transaction('readonly',s=>s.get('cloud-outbox:'+uid))) ?? null; }
  catch(e) { if(e instanceof MissingVaultDatabase)return null; throw e; }
}
/** Queue an explicit initial backup only if it still matches the active local revision. */
export async function queuePendingCloud(pending:PendingCloudBackup):Promise<void> {
  if(!pending.sourceNonce)throw new Error('Lokale Revision fehlt.');
  const db=await connect();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),current=store.get(KEY);
      current.onsuccess=()=>{if(current.result?.nonce!==pending.sourceNonce){tx.abort();return;}
        store.put(pending,'cloud-outbox:'+pending.uid);};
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
      const tx=db.transaction(STORE,'readwrite'), store=tx.objectStore(STORE);
      const key='cloud-outbox:'+sent.uid, request=store.get(key);
      request.onsuccess=()=>{
        const current=request.result as PendingCloudBackup|undefined;
        if(!current)return;
        if(current.envelope.nonce===sent.envelope.nonce)store.delete(key);
        else if(current.expectedRevision===sent.expectedRevision)
          store.put({...current,expectedRevision:revision},key);
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error??new Error('Outbox update failed'));
      tx.onerror=()=>reject(tx.error??new Error('Outbox update failed'));
    });
  } finally {db.close();}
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
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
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
