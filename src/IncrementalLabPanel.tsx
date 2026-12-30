import {useEffect,useRef,useState} from 'react';
import {doc,getDocFromServer,collection,getDocsFromServer,query,orderBy,limit} from 'firebase/firestore';
import {httpsCallable} from 'firebase/functions';
import {cloudDownload,cloudUid,incrementalLabConnection,incrementalLabEnabled,incrementalEmulatorLab} from './cloud';
import {decryptVault,deriveVaultKey,encryptVault} from './crypto';
import {exportEncryptedBackup,newBackupFilename} from './vaultTransfer';
import {saveUserExport} from './fileExport';
import {listChunkMetadataPage,downloadChunkGeneration} from './chunkedCloud';
import type {EncryptedEnvelope} from './crypto';
import {createSyncKey,wrapSyncKey,wrapRotatedSyncKey,unwrapSyncKeyChain,type SyncKeyEnvelope} from './incrementalKeyring';
import {newSalt} from './crypto';
import {validateNewMasterPassword} from './masterPassword';
import {incrementalTransport,stageSyncKey,type IncrementalTransport,type SyncProgress} from './incrementalTransport';
import {ExternalBackupCheck,backupMatches} from './ExternalBackupCheck';
import {SettingInfo} from './SettingInfo';
import {currentLanguage} from './i18n';
import {loadSyncState,saveSyncState,runIncrementalSync,resolveIncrementalSync,syncSingleEntry,type SyncPersistence} from './incrementalSync';
import {planIncremental,restoreIncremental,type SyncIdentity} from './incrementalVault';
import {sameValue} from './incrementalMerge';
import {collectIncrementalOrphans} from './incrementalGc';
import {enrollIncrementalDevice,incrementalDeviceSigner} from './incrementalDevice';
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
  getBackupLocal:()=>Promise<VaultData>;
  cloudFrozen?:boolean;
  replaceLocal:(expected:VaultData,next:VaultData,uid:string)=>Promise<void>;wrappingKey:CryptoKey;salt:string;
  rotateLocalPassword?:(previous:string,next:string,salt:string)=>Promise<void>;
  onNotice:(message:string)=>void;onConflict:()=>void;onConnected?:()=>void;onExportBackup?:()=>Promise<void>};

/** Development-only emulator panel. It is never mounted for a production Firebase project. */
export default function IncrementalLabPanel(props:Props) {
  const latest=useRef(props);latest.current=props;
  const busyRef=useRef(false),sessionRef=useRef<Session|null>(null);
  const [session,setSession]=useState<Session|null>(null),[password,setPassword]=useState('');
  const [authorized,setAuthorized]=useState(false);
  const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const [verifiedBackup,setVerifiedBackup]=useState<VaultData|null>(null);
  const [progress,setProgress]=useState<SyncProgress|null>(null);
  const observe=(transport:IncrementalTransport):IncrementalTransport=>({...transport,report:setProgress});
  const [cloudPassword,setCloudPassword]=useState(''),[oldPassword,setOldPassword]=useState(''),
    [newPassword,setNewPassword]=useState(''),[repeatPassword,setRepeatPassword]=useState('');
  const [alignPassword,setAlignPassword]=useState(false);
  const [conflict,setConflict]=useState<ConflictView|null>(null),[choices,setChoices]=useState<Record<string,'local'|'remote'>>({});
  const [history,setHistory]=useState<Checkpoint[]>([]);
  const [devices,setDevices]=useState<{id:string;state:string}[]>([]);
  const [recovery,setRecovery]=useState<VaultData[]>([]);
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
  useEffect(()=>{
    let cancelled=false;setAuthorized(false);
    if(props.uid && incrementalLabEnabled && !props.cloudFrozen)void incrementalLabConnection(props.uid).then(()=>{if(!cancelled)setAuthorized(true);}).catch(()=>{});
    return ()=>{cancelled=true;};
  },[props.uid,props.cloudFrozen]);
  useEffect(()=>{
    if(props.cloudFrozen){changeSession(null);setStatus('');setVerifiedBackup(null);setProgress(null);}
  },[props.cloudFrozen]);
  const loadChain=async(db:Awaited<ReturnType<typeof incrementalLabConnection>>['db'],envelope:SyncKeyEnvelope,wrapping:CryptoKey,uid:string,vaultId:string,keyId:string)=>
    unwrapSyncKeyChain(envelope,wrapping,uid,vaultId,keyId,async id=>{
      const s=await getDocFromServer(doc(db,'vaults',uid,'incrementalKeys',id));if(!s.exists())throw Error('SYNC_KEY_MISSING');
      return s.data() as SyncKeyEnvelope;
    });
  useEffect(()=>{changeSession(null);setConflict(null);setChoices({});setHistory([]);setDevices([]);setRecovery([]);setLegacy([]);setLegacyId('');setLegacyPassword('');setPassword('');setConfirmed(false);setVerifiedBackup(null);setProgress(null);setStatus('');},[props.uid]);
  const execute=async(fn:()=>Promise<void>)=>{
    if(busyRef.current)return false;
    busyRef.current=true;setBusy(true);setProgress(null);
    try{await fn();return true;}catch(error){
      const code=error instanceof Error?error.message:'';
      if(import.meta.env.DEV && incrementalLabEnabled) {
        const raw=(error as {code?:unknown})?.code;
        const known=['permission-denied','unavailable','failed-precondition','unauthenticated','internal','deadline-exceeded',
          'SYNC_LOCAL_CONFLICT','SYNC_HEAD_INVALID','SYNC_CONFIRMATION_FAILED','SYNC_PENDING_REQUIRED','SYNC_CONFLICT_REQUIRED'];
        const safe=typeof raw==='string'?raw.split('/').pop():code;
        window.dispatchEvent(new CustomEvent('parola-p017-lab-error',{detail:known.includes(safe??'')?safe:'other'}));
      }
      const messages:Record<string,string>={BASELINE_DIFFERENT:'Cloud-Sicherung und lokaler Tresor unterscheiden sich. Migration gestoppt.',
        LEGACY_OUTBOX_PENDING:'Eine bisherige Cloud-Sicherung steht noch aus.',SYNC_ACCESS_REQUIRED:'Dieses Testkonto ist nicht freigegeben.',
        JOIN_REQUIRES_MATCHING_VAULT:'Der lokale Tresor muss für den Beitritt vollständig mit dem Cloud-Stand übereinstimmen.',
        SYNC_LOCAL_CHANGED:'Der lokale Stand wurde während des Vorgangs geändert.',SYNC_REMOTE_CHANGED:'Der Cloud-Stand wurde inzwischen geändert.',
        SYNC_CONFLICT_REQUIRED:'Ein Konflikt muss zuerst aufgelöst werden.',ACCOUNT_CHANGED:'Das angemeldete Konto wurde gewechselt.',
        SYNC_HEAD_INVALID:'Cloud-Schlüssel wurde geändert. Bitte mit dem neuen Cloud-Master-Passwort verbinden.',
        ROTATION_CONFIRM_UNKNOWN:'Schlüsselwechsel nicht eindeutig bestätigt. Bitte erneut verbinden und bei Bedarf das neue Cloud-Passwort eingeben.',
        DEVICE_ENROLL:'Gerät nicht freigegeben. Bitte beim Cloud-Konto erneut anmelden und den Beitritt bestätigen.',
        LOCAL_ROTATION_PENDING:'Cloud-Schlüssel gewechselt. Lokaler Passwortwechsel ausstehend. Bitte mit dem neuen Cloud-Passwort verbinden.'};
      if(code==='SYNC_HEAD_INVALID')changeSession(null);
      setProgress(null);setStatus(messages[code]??(code==='EXTERNAL_BACKUP_REQUIRED'?'Bitte eine aktuelle externe Sicherung lokal prüfen.':'Synchronisierung nicht bestätigt. Lokale Daten und vorhandene Sicherungen bleiben erhalten.'));return false;
    }
    finally{busyRef.current=false;setBusy(false);}
  };
  const sync=async(s:Session,automatic=false)=>{
    if(cloudUid()!==s.identity.uid)throw Error('ACCOUNT_CHANGED');
    const guard=()=>{if(automatic && !latest.current.autoAllowed)throw Error('SYNC_PAUSED');};
    const t:IncrementalTransport={report:setProgress,head:()=>{guard();return s.transport.head();},fetch:r=>{guard();return s.transport.fetch(r);},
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
    changeSession(null);
    let cancelled=false;
    void (async()=>{
      const marker=labMarker(uid);if(!marker)return;
      const connection=await incrementalLabConnection(uid);
      if(connection.head && (connection.head as {keyId:string}).keyId!==marker.keyId){
        if(!cancelled)setStatus('Cloud-Schlüssel geändert. Bitte mit dem neuen Cloud-Master-Passwort verbinden.');return;}
      const snap=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',marker.keyId));
      if(!snap.exists())return;
      const wrapped=snap.data() as SyncKeyEnvelope;
      if(wrapped.wrappingSalt!==props.salt){if(!cancelled)setStatus('Zum Verbinden ist das Cloud-Master-Passwort erforderlich.');return;}
      const keys=await loadChain(connection.db,wrapped,props.wrappingKey,uid,marker.vaultId,marker.keyId);
      const identity={uid,vaultId:marker.vaultId,...keys};
      if(!await loadSyncState(identity) || cancelled || cloudUid()!==uid)return;
      const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,labDeviceId(),marker.keyId,cloudUid);
      const p:SyncPersistence={read:()=>loadSyncState(identity),write:(s,r)=>saveSyncState(identity,s,r),
        local:()=>latest.current.getLocal(),replaceLocal:(a,b)=>latest.current.replaceLocal(a,b,uid)};
      if(!cancelled)changeSession({identity,transport,p,history:historyReader(connection.db,uid),...legacyAccess(connection,uid)});
    })().catch(error=>{if(!cancelled){
      if(import.meta.env.DEV && incrementalLabEnabled){const code=error instanceof Error?error.message:'';
        const safe=['SYNC_STATE_KEY_REQUIRED','SYNC_CONTEXT_MISMATCH','SYNC_KEY_CONTEXT','SYNC_KEY_CHAIN','SYNC_KEY_MISSING'].includes(code)?code:'HYDRATE_ERROR';
        window.dispatchEvent(new CustomEvent('parola-p017-lab-error',{detail:safe}));}
      setStatus('Gespeicherte Synchronisierung konnte nicht geöffnet werden.');
    }});
    return ()=>{cancelled=true;};
    // The wrapping key is held only while the vault is unlocked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[props.uid,props.wrappingKey,props.salt]);
  const connect=()=>execute(async()=>{
    const uid=latest.current.uid;if(!uid || !confirmed || !password)throw Error('CONSENT_REQUIRED');
    const entered=password;setPassword('');
    const connection=await incrementalLabConnection(uid),local=await readLocalVault();
    if(!local)throw Error('LOCAL_MISSING');
    if(!connection.head && (!verifiedBackup || !backupMatches(verifiedBackup,await latest.current.getBackupLocal())))throw Error('EXTERNAL_BACKUP_REQUIRED');
    const localWrapping=await deriveVaultKey(entered,local.salt);
    await decryptVault(local,localWrapping); // Verify the entered local master password.
    try{await enrollIncrementalDevice(connection.functions,uid,labDeviceId());}catch{throw Error('DEVICE_ENROLL');}
    let marker=labMarker(uid);
    let align:{password:string;salt:string}|null=null;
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
    let keys:{master:CryptoKey;previousMasters:CryptoKey[]};
    if(marker) {
      const snap=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',keyId));
      if(!snap.exists())throw Error('SYNC_KEY_MISSING');
      const wrapped=snap.data() as SyncKeyEnvelope;
      const cloudEntered=cloudPassword || entered;setCloudPassword('');
      const wrapping=wrapped.wrappingSalt===local.salt?localWrapping:await deriveVaultKey(cloudEntered,wrapped.wrappingSalt);
      keys=await loadChain(connection.db,wrapped,wrapping,uid,vaultId,keyId);
      if(alignPassword && cloudPassword && wrapped.wrappingSalt!==local.salt && props.rotateLocalPassword)
        align={password:cloudEntered,salt:wrapped.wrappingSalt};
    } else {
      keys={master:await createSyncKey(),previousMasters:[]};
      await stageSyncKey(connection.db,await wrapSyncKey(keys.master,localWrapping,uid,vaultId,keyId,local.salt),cloudUid);
    }
    const identity={uid,vaultId,...keys};
    const transport=observe(incrementalTransport(connection.db,connection.functions,uid,vaultId,labDeviceId(),keyId,cloudUid));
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
    changeSession(s);setStatus('Synchronisierung serverseitig bestätigt.');setConfirmed(false);setAlignPassword(false);props.onConnected?.();
    if(align && props.rotateLocalPassword)try{await props.rotateLocalPassword(entered,align.password,align.salt);}
      catch{throw Error('LOCAL_ROTATION_PENDING');}
  });
  useEffect(()=>{
    if(!session || !props.autoAllowed || props.cloudFrozen || conflict)return;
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
  },[session,props.vault,props.autoAllowed,props.cloudFrozen,conflict]);
  const collect=async(s:Session)=>{
    const connection=await incrementalLabConnection(s.identity.uid);
    return collectIncrementalOrphans(s.identity,s.transport,connection.db,connection.functions,cloudUid,async()=> (await s.p.read())?.state??null);
  };
  useEffect(()=>{
    if(!session || !props.autoAllowed || props.cloudFrozen || conflict)return;
    const key='parola.p017.lab.gc:'+session.identity.uid,month=30*86400000;
    const last=Number(localStorage.getItem(key)??0);
    if(!last){localStorage.setItem(key,String(Date.now()));return;}
    if(Date.now()-last<month)return;
    const timer=window.setTimeout(()=>{
      if(!latest.current.autoAllowed || busyRef.current || cloudUid()!==session.identity.uid)return;
      void execute(async()=>{await collect(session);localStorage.setItem(key,String(Date.now()));});
    },5000);
    return ()=>window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[session,props.autoAllowed,props.cloudFrozen,conflict,props.vault]);
  const rotate=()=>execute(async()=>{
    const s=sessionRef.current,previous=oldPassword,next=newPassword,confirmation=repeatPassword;
    setOldPassword('');setNewPassword('');setRepeatPassword('');
    if(!s || !props.rotateLocalPassword || validateNewMasterPassword(next,confirmation))throw Error('ROTATION_INPUT');
    const local=await readLocalVault();if(!local)throw Error('LOCAL_MISSING');
    await decryptVault(local,await deriveVaultKey(previous,local.salt));
    if((s.identity.previousMasters?.length??0)>=30)throw Error('SYNC_KEY_CHAIN');
    const uid=s.identity.uid,head=await s.transport.head();if(!head)throw Error('SYNC_HEAD_INVALID');
    const connection=await incrementalLabConnection(uid),salt=newSalt(),wrapping=await deriveVaultKey(next,salt);
    const master=await createSyncKey(),keyId=crypto.randomUUID(),marker=labMarker(uid);
    if(!marker || cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
    const envelope=await wrapRotatedSyncKey(master,wrapping,s.identity.master,uid,s.identity.vaultId,keyId,marker.keyId,salt);
    await stageSyncKey(connection.db,envelope,cloudUid);
    const check=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',keyId));
    const newKeys=await loadChain(connection.db,check.data() as SyncKeyEnvelope,wrapping,uid,s.identity.vaultId,keyId);
    const grant=await getDocFromServer(doc(connection.db,'incrementalAccess',uid)),gcEpoch=grant.data()?.gcEpoch??0;
    const prior=await restoreIncremental(s.identity,head.root,r=>s.transport.fetch(r));
    const nextIdentity={uid,vaultId:s.identity.vaultId,...newKeys};
    const plan=await planIncremental(nextIdentity,prior.vault,prior,{},true);
    for(const object of plan.objects)await s.transport.stage(object);
    const verified=await restoreIncremental(nextIdentity,plan.snapshot.root,r=>s.transport.fetch(r));
    if(!sameValue(verified.vault,prior.vault))throw Error('ROTATION_VERIFY');
    const deviceId=labDeviceId(),request={vaultId:s.identity.vaultId,deviceId,keyId,
      expectedKeyId:marker.keyId,expectedRoot:head.root.revision,root:plan.snapshot.root,gcEpoch};
    const deviceSignature=await incrementalDeviceSigner(uid,deviceId)('rotate',request);
    try {await httpsCallable(connection.functions,'rotateIncrementalDataKey')({...request,deviceSignature});}
    catch {changeSession(null);throw Error('ROTATION_CONFIRM_UNKNOWN');}
    let confirmed;try{confirmed=await incrementalLabConnection(uid);}catch{changeSession(null);throw Error('LOCAL_ROTATION_PENDING');}
    if((confirmed.head as {keyId:string;root:{revision:string}}|null)?.keyId!==keyId ||
      (confirmed.head as {root:{revision:string}}).root.revision!==plan.snapshot.root.revision){changeSession(null);throw Error('LOCAL_ROTATION_PENDING');}
    saveLabMarker(uid,{vaultId:s.identity.vaultId,keyId});changeSession(null);
    // The new cloud wrapper is durable before the local password changes. If the
    // local commit fails, the new cloud password can be entered on reconnect.
    try {await props.rotateLocalPassword(previous,next,salt);}catch{throw Error('LOCAL_ROTATION_PENDING');}
    setStatus('Master-Passwort und Cloud-Datenschlüssel gewechselt. Historische Schlüssel bleiben verschlüsselt verfügbar.');
  });
  useEffect(()=>{
    const single=(event:Event)=>{
      const id=(event as CustomEvent<unknown>).detail;
      if(typeof id!=='string')return;
      if(!sessionRef.current){latest.current.onNotice('Bitte die verschlüsselte Synchronisierung zuerst verbinden.');latest.current.onConflict();return;}
      void execute(async()=>{
        try {const s=sessionRef.current!;await syncSingleEntry(s.identity,s.transport,s.p,id,await readIncrementalRemovals(s.identity.uid));
          latest.current.onNotice('Eintrag serverseitig bestätigt.');}
        catch {latest.current.onNotice('Einzelsynchronisierung nicht bestätigt. Bitte Synchronisierungsstatus prüfen.');latest.current.onConflict();throw Error('SYNC_SINGLE_FAILED');}
      });
    };
    window.addEventListener('parola-p017-single',single);return ()=>window.removeEventListener('parola-p017-single',single);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  if(!incrementalLabEnabled || !props.visible || !authorized)return null;
  const english=currentLanguage()!=='de';
  return <section id="setting-incremental" tabIndex={-1} className="settings-card"><h2>{incrementalEmulatorLab?'P0.17 · Isoliertes Synchronisierungslabor':'Verschlüsselte Synchronisierung'} <SettingInfo name="incremental" english={english}/></h2>
    <p>{incrementalEmulatorLab?'Nur für synthetische Daten im lokalen Firebase-Emulator.':'Für dieses Konto freigegeben. Vor der Migration eine externe Sicherung prüfen.'}</p>
    {!session && <>{props.onExportBackup&&<button type="button" disabled={busy} onClick={()=>void execute(async()=>{
      await props.onExportBackup!();setStatus('Verschlüsselter Export angefordert. Prüfe anschließend die gespeicherte Datei.');
    })}>Externe Sicherung exportieren</button>}
      <ExternalBackupCheck getLocal={()=>latest.current.getBackupLocal()} onVerified={setVerifiedBackup}/>
      <label>Master-Passwort lokal eingeben<input type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label>Cloud-Master-Passwort bei Schlüsselwechsel (falls abweichend)<input type="password" autoComplete="off" value={cloudPassword} onChange={e=>setCloudPassword(e.target.value)}/></label>
      {props.rotateLocalPassword && <label><input type="checkbox" checked={alignPassword} onChange={e=>setAlignPassword(e.target.checked)}/>
        Lokales Master-Passwort nach erfolgreicher Prüfung ebenfalls auf das Cloud-Passwort ändern</label>}
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Dieses Gerät autorisieren, Migration beziehungsweise Beitritt bestätigen und die bestehende Einstellung zur automatischen Cloud-Synchronisierung auf dieses Format anwenden.</label>
      <button type="button" disabled={busy || !confirmed || !password || !props.uid} onClick={()=>void connect()}>Prüfen und verbinden</button></>}
    {progress&&<div className="sync-progress" role="status">
      <strong>{{upload:'Verschlüsselte Segmente übertragen',verify:'Segmente prüfen',activate:'Cloud-Stand bestätigen',confirmed:'Cloud-Stand bestätigt'}[progress.phase]}</strong>
      <progress value={progress.done} max={Math.max(1,progress.total)}/>
      <small>{progress.done}/{progress.total} Segmente · {progress.entries} geänderte Einträge · {progress.attachments} Anhänge</small>
      <small>Verschlüsselte Nutzdaten im Plan: {progress.ciphertextChars.toLocaleString()} Base64-Zeichen</small>
    </div>}
    {session && <div><button type="button" disabled={busy} onClick={()=>void execute(async()=>{await sync(session);})}>Jetzt synchronisieren</button> <SettingInfo name="single" english={english}/></div>}
    {session && <button type="button" disabled={busy || !!conflict} onClick={()=>void execute(async()=>{
      const count=await collect(session);setStatus(`${count} nicht referenzierte alte Zwischenstände bereinigt.`);
    })}>Zwischenstände sicher prüfen</button>}
    {session && <div><button type="button" disabled={busy} onClick={()=>void execute(async()=>{
      const saved=await session.p.read();setRecovery((saved?.state.recovery??[]).map(r=>r.plan.snapshot.vault));
      setStatus('Lokal gespeicherte Wiederaufnahme-Pläne geprüft.');
    })}>Lokale Wiederaufnahme anzeigen</button>
      {recovery.map((vault,index)=><button key={index} type="button" disabled={busy} onClick={()=>void execute(async()=>{
        const envelope=await encryptVault(vault,props.wrappingKey,props.salt);
        if(!sameValue(await decryptVault(envelope,props.wrappingKey),vault))throw Error('EXPORT_VERIFY');
        await saveUserExport(newBackupFilename('parola'),'application/json',exportEncryptedBackup(envelope));
        setStatus('Verschlüsselter Export angefordert.');
      })}>Wiederaufnahme {index+1} verschlüsselt exportieren</button>)}
    </div>}
    {session && <details><summary>Autorisierte Geräte</summary>
      <button type="button" disabled={busy} onClick={()=>void execute(async()=>{
        const uid=session.identity.uid,connection=await incrementalLabConnection(uid);
        const list=await getDocsFromServer(collection(connection.db,'vaults',uid,'incrementalDevices'));
        if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
        setDevices(list.docs.map(d=>({id:d.id,state:String(d.data().state)})));
      })}>Geräte laden</button>
      {devices.map(d=><div key={d.id}>{d.id} · {d.state}
        {d.state==='enabled' && d.id!==labDeviceId() && <button type="button" disabled={busy} onClick={()=>void execute(async()=>{
          const uid=session.identity.uid,connection=await incrementalLabConnection(uid);
          if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
          await httpsCallable(connection.functions,'revokeIncrementalDevice')({deviceId:d.id});
          setDevices(old=>old.map(item=>item.id===d.id?{...item,state:'revoked'}:item));
          setStatus('Gerät gesperrt.');
        })}>Gerät sperren</button>}</div>)}
    </details>}
    {session && props.rotateLocalPassword && <details><summary>Master-Passwort und Datenschlüssel wechseln</summary><SettingInfo name="master" english={english}/>
      <label>Bisheriges Master-Passwort<input type="password" autoComplete="off" value={oldPassword} onChange={e=>setOldPassword(e.target.value)}/></label>
      <label>Neues Master-Passwort<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>
      <label>Neues Passwort wiederholen<input type="password" autoComplete="new-password" value={repeatPassword} onChange={e=>setRepeatPassword(e.target.value)}/></label>
      <button type="button" disabled={busy || !!conflict || !oldPassword || !!validateNewMasterPassword(newPassword,repeatPassword)} onClick={()=>void rotate()}>Schlüsselwechsel bestätigen</button>
    </details>}
    {session && <div><button type="button" disabled={busy} onClick={()=>void execute(async()=>{
      if(await sync(session)){setHistory(await session.history());setStatus('Vollständiger Cloud-Stand bestätigt.');}
    })}>Vollständigen Cloud-Stand sichern</button>
      <button type="button" disabled={busy} onClick={()=>void execute(async()=>setHistory(await session.history()))}>Sicherungshistorie laden</button> <SettingInfo name="history" english={english}/> <SettingInfo name="restore" english={english}/>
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
    {session && conflict && <div><SettingInfo name="conflict" english={english}/>{conflict.conflicts.flatMap(c=>c.details.map(d=>{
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
