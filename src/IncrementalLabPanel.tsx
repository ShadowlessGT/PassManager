import {useEffect,useRef,useState} from 'react';
import {doc,getDocFromServer,collection,getDocsFromServer,query,orderBy,limit} from 'firebase/firestore';
import {httpsCallable} from 'firebase/functions';
import {cloudDownload,cloudUid,incrementalLabConnection,incrementalLabEnabled} from './cloud';
import {decryptVault,deriveVaultKey,encryptVault} from './crypto';
import {exportEncryptedBackup,newBackupFilename} from './vaultTransfer';
import {saveUserExport} from './fileExport';
import {listChunkMetadataPage,downloadChunkGeneration} from './chunkedCloud';
import type {EncryptedEnvelope} from './crypto';
import {createSyncKey,wrapSyncKey,unwrapSyncKey,type SyncKeyEnvelope} from './incrementalKeyring';
import {incrementalTransport,stageSyncKey,type IncrementalTransport} from './incrementalTransport';
import {loadSyncState,saveSyncState,runIncrementalSync,resolveIncrementalSync,syncSingleEntry,type SyncPersistence} from './incrementalSync';
import {restoreIncremental,type SyncIdentity} from './incrementalVault';
import {sameValue} from './incrementalMerge';
import {labMarker,saveLabMarker,labDeviceId} from './incrementalLab';
import {readLocalVault,readPendingCloud,readIncrementalRemovals} from './storage';
import type {VaultData} from './types';
import type {VaultConflict} from './incrementalReconcile';

type Checkpoint={root:Parameters<typeof restoreIncremental>[1];sequence:number;createdAt:number};
type LegacyArchive={chunkHead:string|null;legacyEnvelope:EncryptedEnvelope|null};
type LegacyItem={id:string;createdAt:number};
type Session={identity:SyncIdentity;transport:IncrementalTransport;p:SyncPersistence;history:()=>Promise<Checkpoint[]>;
  legacyHistory:()=>Promise<LegacyItem[]>;legacyEnvelope:(id:string)=>Promise<EncryptedEnvelope>};
type ConflictView={conflicts:VaultConflict[];preview:VaultData;local:VaultData;head:string};
type Props={visible:boolean;uid:string|null;vault:VaultData;autoAllowed:boolean;getLocal:()=>Promise<VaultData>;
  replaceLocal:(expected:VaultData,next:VaultData,uid:string)=>Promise<void>;wrappingKey:CryptoKey;salt:string;
  onNotice:(message:string)=>void;onConflict:()=>void};

/** Development-only emulator panel. It is never mounted for a production Firebase project. */
export default function IncrementalLabPanel(props:Props) {
  const latest=useRef(props);latest.current=props;
  const busyRef=useRef(false),sessionRef=useRef<Session|null>(null);
  const [session,setSession]=useState<Session|null>(null),[password,setPassword]=useState('');
  const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const [conflict,setConflict]=useState<ConflictView|null>(null),[choices,setChoices]=useState<Record<string,'local'|'remote'>>({});
  const [history,setHistory]=useState<Checkpoint[]>([]);
  const [legacy,setLegacy]=useState<LegacyItem[]>([]),[legacyId,setLegacyId]=useState(''),[legacyPassword,setLegacyPassword]=useState('');
  const legacyAccess=(connection:Awaited<ReturnType<typeof incrementalLabConnection>>,uid:string)=>{
    const archive=async()=>{
      if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
      return (await httpsCallable<unknown,LegacyArchive>(connection.functions,'getIncrementalLegacyArchive')({})).data;
    };
    return {legacyHistory:async()=>{
      const a=await archive(),items:LegacyItem[]=a.legacyEnvelope?[{id:'legacy',createdAt:a.legacyEnvelope.updatedAt}]:[];
      let cursor=a.chunkHead;
      for(let n=0;cursor && n<10;n++) {const page=await listChunkMetadataPage(connection.db,uid,cloudUid,cursor);
        items.push(...page.entries);cursor=page.next;}
      return items;
    },legacyEnvelope:async(id:string)=>{
      if(id==='legacy'){const value=(await archive()).legacyEnvelope;if(!value)throw Error('MISSING');return value;}
      return downloadChunkGeneration(connection.db,uid,id,cloudUid);
    }};
  };
  const historyReader=(db:Awaited<ReturnType<typeof incrementalLabConnection>>['db'],uid:string)=>async()=>{
    if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
    const result=await getDocsFromServer(query(collection(db,'vaults',uid,'incrementalCommits'),orderBy('sequence','desc'),limit(30)));
    if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
    return result.docs.map(d=>({root:d.data().root,sequence:d.data().sequence,createdAt:d.data().createdAt?.toMillis?.()??0} as Checkpoint));
  };
  const changeSession=(s:Session|null)=>{sessionRef.current=s;setSession(s);};
  useEffect(()=>{changeSession(null);setConflict(null);setChoices({});setHistory([]);setLegacy([]);setLegacyId('');setLegacyPassword('');setPassword('');setConfirmed(false);setStatus('');},[props.uid]);
  const execute=async(fn:()=>Promise<void>)=>{
    if(busyRef.current)return false;
    busyRef.current=true;setBusy(true);
    try{await fn();return true;}catch(error){
      const code=error instanceof Error?error.message:'';
      if(import.meta.env.DEV && incrementalLabEnabled) {
        const raw=(error as {code?:unknown})?.code;
        const known=['permission-denied','unavailable','failed-precondition','unauthenticated','internal','deadline-exceeded'];
        const safe=typeof raw==='string'?raw.split('/').pop():'';
        window.dispatchEvent(new CustomEvent('parola-p017-lab-error',{detail:known.includes(safe??'')?safe:'other'}));
      }
      const messages:Record<string,string>={BASELINE_DIFFERENT:'Cloud-Sicherung und lokaler Tresor unterscheiden sich. Migration gestoppt.',
        LEGACY_OUTBOX_PENDING:'Eine bisherige Cloud-Sicherung steht noch aus.',SYNC_ACCESS_REQUIRED:'Dieses Testkonto ist nicht freigegeben.',
        JOIN_REQUIRES_MATCHING_VAULT:'Der lokale Tresor muss für den Beitritt vollständig mit dem Cloud-Stand übereinstimmen.',
        SYNC_LOCAL_CHANGED:'Der lokale Stand wurde während des Vorgangs geändert.',SYNC_REMOTE_CHANGED:'Der Cloud-Stand wurde inzwischen geändert.',
        SYNC_CONFLICT_REQUIRED:'Ein Konflikt muss zuerst aufgelöst werden.',ACCOUNT_CHANGED:'Das angemeldete Konto wurde gewechselt.'};
      setStatus(messages[code]??'Synchronisierung nicht bestätigt. Lokale Daten und vorhandene Sicherungen bleiben erhalten.');return false;
    }
    finally{busyRef.current=false;setBusy(false);}
  };
  const sync=async(s:Session,automatic=false)=>{
    if(cloudUid()!==s.identity.uid)throw Error('ACCOUNT_CHANGED');
    const guard=()=>{if(automatic && !latest.current.autoAllowed)throw Error('SYNC_PAUSED');};
    const t:IncrementalTransport={head:()=>{guard();return s.transport.head();},fetch:r=>{guard();return s.transport.fetch(r);},
      fetchRevision:r=>{guard();return s.transport.fetchRevision(r);},stage:o=>{guard();return s.transport.stage(o);},
      activate:(r,e,b)=>{guard();return s.transport.activate(r,e,b);}};
    const removals=await readIncrementalRemovals(s.identity.uid);
    const result=await runIncrementalSync(s.identity,t,s.p,{removals});
    if(result.status==='conflict') {
      setConflict({conflicts:result.conflicts,preview:result.preview,local:result.local,head:result.head});setChoices({});
      setStatus('Konflikt erkannt. Bitte die Versionen auswählen.');
      return false;
    } else {setConflict(null);setStatus('Synchronisierung serverseitig bestätigt.');return true;}
  };
  useEffect(()=>{
    const uid=props.uid;if(!uid || !incrementalLabEnabled)return;
    let cancelled=false;
    void (async()=>{
      const marker=labMarker(uid);if(!marker)return;
      const connection=await incrementalLabConnection(uid);
      const snap=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',marker.keyId));
      if(!snap.exists())return;
      const wrapped=snap.data() as SyncKeyEnvelope;
      if(wrapped.wrappingSalt!==props.salt){if(!cancelled)setStatus('Zum Verbinden ist das Cloud-Master-Passwort erforderlich.');return;}
      const master=await unwrapSyncKey(wrapped,props.wrappingKey,uid,marker.vaultId,marker.keyId);
      const identity={uid,vaultId:marker.vaultId,master};
      if(!await loadSyncState(identity) || cancelled || cloudUid()!==uid)return;
      const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,labDeviceId(),marker.keyId,cloudUid);
      const p:SyncPersistence={read:()=>loadSyncState(identity),write:(s,r)=>saveSyncState(identity,s,r),
        local:()=>latest.current.getLocal(),replaceLocal:(a,b)=>latest.current.replaceLocal(a,b,uid)};
      if(!cancelled)changeSession({identity,transport,p,history:historyReader(connection.db,uid),...legacyAccess(connection,uid)});
    })().catch(()=>{if(!cancelled)setStatus('Gespeicherte Synchronisierung konnte nicht geöffnet werden.');});
    return ()=>{cancelled=true;};
    // The wrapping key is held only while the vault is unlocked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[props.uid,props.wrappingKey,props.salt]);
  const connect=()=>execute(async()=>{
    const uid=latest.current.uid;if(!uid || !confirmed || !password)throw Error('CONSENT_REQUIRED');
    const entered=password;setPassword('');
    const connection=await incrementalLabConnection(uid),local=await readLocalVault();
    if(!local)throw Error('LOCAL_MISSING');
    const localWrapping=await deriveVaultKey(entered,local.salt);
    await decryptVault(local,localWrapping); // Verify the entered local master password.
    let marker=labMarker(uid);
    const remoteHead=connection.head as {vaultId:string;keyId:string;root:Parameters<typeof restoreIncremental>[1];sequence:number}|null;
    let baselineToken:string|null=null;
    if(!remoteHead) {
      if(await readPendingCloud(uid))throw Error('LEGACY_OUTBOX_PENDING');
      const baseline=await cloudDownload(uid);
      if(baseline) {
        const old=await decryptVault(baseline,await deriveVaultKey(entered,baseline.salt)),current=await latest.current.getLocal();
        if(old.backupWithoutImages || !sameValue(old.entries,current.entries) || !sameValue(old.categories??[],current.categories??[]))throw Error('BASELINE_DIFFERENT');
        baselineToken=`${baseline.nonce}:${baseline.updatedAt}`;
      }
    }
    if(remoteHead)marker={vaultId:remoteHead.vaultId,keyId:remoteHead.keyId};
    const vaultId=marker?.vaultId??crypto.randomUUID(),keyId=marker?.keyId??crypto.randomUUID();
    let master:CryptoKey;
    if(marker) {
      const snap=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',keyId));
      if(!snap.exists())throw Error('SYNC_KEY_MISSING');
      const wrapped=snap.data() as SyncKeyEnvelope;
      const wrapping=wrapped.wrappingSalt===local.salt?localWrapping:await deriveVaultKey(entered,wrapped.wrappingSalt);
      master=await unwrapSyncKey(wrapped,wrapping,uid,vaultId,keyId);
    } else {
      master=await createSyncKey();
      await stageSyncKey(connection.db,await wrapSyncKey(master,localWrapping,uid,vaultId,keyId,local.salt),cloudUid);
    }
    const identity={uid,vaultId,master};
    const transport=incrementalTransport(connection.db,connection.functions,uid,vaultId,labDeviceId(),keyId,cloudUid);
    const p:SyncPersistence={read:()=>loadSyncState(identity),write:(s,r)=>saveSyncState(identity,s,r),
      local:()=>latest.current.getLocal(),replaceLocal:(a,b)=>latest.current.replaceLocal(a,b,uid)};
    const s={identity,transport,p,history:historyReader(connection.db,uid),...legacyAccess(connection,uid)};
    const state=await p.read();
    if(remoteHead && !state) {
      const restored=await restoreIncremental(identity,remoteHead.root,r=>transport.fetch(r));
      if(!sameValue(restored.vault,await p.local()))throw Error('JOIN_REQUIRES_MATCHING_VAULT');
      await p.write({base:restored,sequence:remoteHead.sequence,pending:null,expected:null,baseline:null,before:null},null);
    }
    saveLabMarker(uid,{vaultId,keyId});
    if(!remoteHead && !state) {
      await runIncrementalSync(identity,transport,p,{initial:{baseline:baselineToken,verified:true,externalBackupConfirmed:true}});
    } else if(!await sync(s)){changeSession(s);setConfirmed(false);return;}
    changeSession(s);setStatus('Synchronisierung serverseitig bestätigt.');setConfirmed(false);
  });
  useEffect(()=>{
    if(!session || !props.autoAllowed || conflict)return;
    let timer=0,cancelled=false,failures=0;
    const attempt=async()=>{
      if(cancelled)return;
      if(busyRef.current){timer=window.setTimeout(()=>void attempt(),2000);return;}
      const ok=await execute(async()=>{await sync(session,true);});
      if(!ok && !cancelled && latest.current.autoAllowed)timer=window.setTimeout(()=>void attempt(),Math.min(300000,30000*2**Math.min(failures++,4)));
    };
    timer=window.setTimeout(()=>void attempt(),1200);
    const online=()=>{window.clearTimeout(timer);void attempt();};
    window.addEventListener('online',online);
    return ()=>{cancelled=true;window.clearTimeout(timer);window.removeEventListener('online',online);};
    // Each durable vault change schedules one attempt. Network failures retry on reconnect or explicit sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[session,props.vault,props.autoAllowed,conflict]);
  useEffect(()=>{
    const single=(event:Event)=>{
      const id=(event as CustomEvent<unknown>).detail;
      if(typeof id!=='string')return;
      if(!sessionRef.current){latest.current.onNotice('Bitte die P0.17-Laborsitzung zuerst entsperren und verbinden.');latest.current.onConflict();return;}
      void execute(async()=>{
        try {const s=sessionRef.current!;await syncSingleEntry(s.identity,s.transport,s.p,id,await readIncrementalRemovals(s.identity.uid));
          latest.current.onNotice('Eintrag serverseitig bestätigt.');}
        catch {latest.current.onNotice('Einzelsynchronisierung nicht bestätigt. Bitte Synchronisierungsstatus prüfen.');latest.current.onConflict();throw Error('SYNC_SINGLE_FAILED');}
      });
    };
    window.addEventListener('parola-p017-single',single);return ()=>window.removeEventListener('parola-p017-single',single);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  if(!incrementalLabEnabled || !props.visible)return null;
  return <section className="settings-card"><h2>P0.17 · Isoliertes Synchronisierungslabor</h2>
    <p>Nur für synthetische Daten im lokalen Firebase-Emulator.</p>
    {!session && <><label>Master-Passwort lokal eingeben<input type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Vollständige externe Sicherung geprüft. Migration beziehungsweise Beitritt bestätigen und die bestehende Einstellung zur automatischen Cloud-Synchronisierung auf dieses Format anwenden.</label>
      <button type="button" disabled={busy || !confirmed || !password || !props.uid} onClick={()=>void connect()}>Prüfen und verbinden</button></>}
    {session && <button type="button" disabled={busy} onClick={()=>void execute(async()=>{await sync(session);})}>Jetzt synchronisieren</button>}
    {session && <div><button type="button" disabled={busy} onClick={()=>void execute(async()=>{
      if(await sync(session)){setHistory(await session.history());setStatus('Vollständiger Cloud-Stand bestätigt.');}
    })}>Vollständigen Cloud-Stand sichern</button>
      <button type="button" disabled={busy} onClick={()=>void execute(async()=>setHistory(await session.history()))}>Sicherungshistorie laden</button>
      {history.map(h=><div key={h.root.revision}>Revision {h.sequence} · {new Date(h.createdAt).toLocaleString()}
        <button type="button" disabled={busy} onClick={()=>void execute(async()=>{
          const restored=await restoreIncremental(session.identity,h.root,r=>session.transport.fetch(r));
          const envelope=await encryptVault(restored.vault,props.wrappingKey,props.salt);
          if(!sameValue(await decryptVault(envelope,props.wrappingKey),restored.vault))throw Error('EXPORT_VERIFY');
          await saveUserExport(newBackupFilename('parola'),'application/json',exportEncryptedBackup(envelope));
          setStatus('Verschlüsselter Sicherungsexport angefordert.');
        })}>Vollständig prüfen und exportieren</button></div>)}
    </div>}
    {session && <div><button type="button" disabled={busy} onClick={()=>void execute(async()=>setLegacy(await session.legacyHistory()))}>Frühere P0.16-Sicherungen laden</button>
      {legacy.map(item=><button key={item.id} type="button" onClick={()=>{setLegacyId(item.id);setLegacyPassword('');}}>
        {new Date(item.createdAt).toLocaleString()}</button>)}
      {legacyId && <><label>Passwort dieser Sicherung<input type="password" autoComplete="off" value={legacyPassword} onChange={e=>setLegacyPassword(e.target.value)}/></label>
        <button type="button" disabled={busy || !legacyPassword} onClick={()=>void execute(async()=>{
          const entered=legacyPassword;setLegacyPassword('');const env=await session.legacyEnvelope(legacyId);
          await decryptVault(env,await deriveVaultKey(entered,env.salt));
          await saveUserExport(newBackupFilename('parola'),'application/json',exportEncryptedBackup(env));
          setLegacyId('');setStatus('Historische Sicherung geprüft. Verschlüsselter Export angefordert.');
        })}>Prüfen und verschlüsselt exportieren</button></>}
    </div>}
    {session && conflict && <div>{conflict.conflicts.flatMap(c=>c.details.map(d=>{
      const id=`${c.kind}:${c.id}:${d.group}`;
      const display=(v:unknown)=>{
        if(v===null || v===undefined)return 'Gelöscht / nicht vorhanden';
        if(d.group==='record' && typeof v==='object') {const r=v as {title?:string;name?:string;password?:string};return [r.title??r.name??'',r.password??''].join(' · ');}
        return JSON.stringify(v);
      };
      return <div key={id}><label>{c.kind} {c.id} · {d.group}<select value={choices[id]??''} onChange={e=>setChoices(old=>({...old,[id]:e.target.value as 'local'|'remote'}))}>
        <option value="">Version wählen</option><option value="local">Lokale Version</option><option value="remote">Cloud-Version</option></select></label>
        <details><summary>Werte ausdrücklich anzeigen</summary><p>Lokal {display(d.local)}</p><p>Cloud {display(d.remote)}</p></details></div>;
    }))}<button type="button" disabled={busy || conflict.conflicts.some(c=>c.details.some(d=>!choices[`${c.kind}:${c.id}:${d.group}`]))}
      onClick={()=>void execute(async()=>{await resolveIncrementalSync(session.identity,session.transport,session.p,conflict.local,conflict.head,choices,await readIncrementalRemovals(session.identity.uid));setConflict(null);setStatus('Konfliktentscheidung gespeichert.');})}>Auswahl speichern</button></div>}
    <p role="status">{busy?'Wird geprüft …':status}</p>
  </section>;
}
