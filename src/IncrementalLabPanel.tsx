import {useEffect,useRef,useState} from 'react';
import {doc,getDocFromServer,collection,getDocsFromServer,query,orderBy,limit} from 'firebase/firestore';
import {cloudDownload,cloudUid,incrementalLabConnection,incrementalLabEnabled,incrementalEmulatorLab} from './cloud';
import {decryptVault,deriveVaultKey,encryptVault} from './crypto';
import {newBackupFilename} from './vaultTransfer';
import {saveLegacyBackup,saveStreamBackup} from './streamBackup';
import {listChunkMetadataPage,downloadChunkGeneration} from './chunkedCloud';
import type {EncryptedEnvelope} from './crypto';
import {createSyncKey,wrapSyncKey,wrapRotatedSyncKey,unwrapSyncKeyChain,type SyncKeyEnvelope} from './incrementalKeyring';
import {newSalt} from './crypto';
import {validateNewMasterPassword} from './masterPassword';
import {incrementalTransport,stageSyncKey,type IncrementalTransport,type SyncProgress} from './incrementalTransport';
import {ExternalBackupCheck,backupMatches,equalBackupValue} from './ExternalBackupCheck';
import {SettingInfo} from './SettingInfo';
import {currentLanguage} from './i18n';
import {loadSyncState,saveSyncState,runIncrementalSync,resolveIncrementalSync,syncSingleEntry,type SyncPersistence} from './incrementalSync';
import {planIncremental,restoreIncremental,type SyncIdentity} from './incrementalVault';
import {sameValue} from './incrementalMerge';
import {projectSyncImages,mergeSyncImages,DEFAULT_IMAGE_SYNC,type ImageSyncPolicy} from './imageSync';
import {labMarker,saveLabMarker,labDeviceId,pendingLabMarker,savePendingLabMarker,clearPendingLabMarker} from './incrementalLab';
import {readLocalVault,readPendingCloud,readIncrementalRemovals} from './storage';
import type {VaultData} from './types';
import type {VaultConflict} from './incrementalReconcile';
import {cloudNetworkAllowed,wifiOnlyEnabled} from './cloudNetwork';
import {backupText} from './backupText';
import {safeSyncDiagnostic,logSyncDiagnostic,type SyncDiagnosticStep} from './syncDiagnostics';
import {inspectSyncIds,needsSyncIdRepair,repairSyncIds} from './syncIdRepair';
import {cloudStatusText,cloudControlText} from './cloudStatusText';

type Checkpoint={root:Parameters<typeof restoreIncremental>[1];sequence:number;createdAt:number};
type LegacyArchive={chunkHead?:string|null;envelope?:EncryptedEnvelope|null};
type LegacyItem={id:string;createdAt:number};
type Session={identity:SyncIdentity;transport:IncrementalTransport;p:SyncPersistence;history:()=>Promise<Checkpoint[]>;
  legacyHistory:()=>Promise<LegacyItem[]>;legacyEnvelope:(id:string)=>Promise<EncryptedEnvelope>};
type ConflictView={conflicts:VaultConflict[];preview:VaultData;local:VaultData;head:string};
type Props={visible:boolean;uid:string|null;vault:VaultData;autoAllowed:boolean;getLocal:()=>Promise<VaultData>;
  getBackupLocal:()=>Promise<VaultData>;
  cloudFrozen?:boolean;cloudActive?:boolean;
  imagePolicy?:ImageSyncPolicy;
  syncPreferencesVersion?:unknown;
  replaceLocal:(expected:VaultData,next:VaultData,uid:string)=>Promise<void>;wrappingKey:CryptoKey;salt:string;
  rotateLocalPassword?:(previous:string,next:string,salt:string)=>Promise<void>;
  onNotice:(message:string)=>void;onConflict:()=>void;onConnected?:()=>void;onDisconnected?:()=>void;onExportBackup?:()=>Promise<boolean|undefined>};

/** Explicit account-level connection and recovery for encrypted synchronization. */
export default function IncrementalLabPanel(props:Props) {
  const latest=useRef(props);latest.current=props;
  const busyRef=useRef(false),sessionRef=useRef<Session|null>(null);
  const diagnosticStep=useRef<SyncDiagnosticStep>('operation');
  const [session,setSession]=useState<Session|null>(null),[needsCloudPassword,setNeedsCloudPassword]=useState(false);
  const [authorized,setAuthorized]=useState(false);
  const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const [confirmedAt,setConfirmedAt]=useState<number|null>(null);
  const [confirmedCount,setConfirmedCount]=useState<number|null>(null);
  const [pendingChanges,setPendingChanges]=useState<boolean|null>(null);
  const recordConfirmation=(uid:string,count:number,time:number|null)=>{
    if(time)try{localStorage.setItem('parola.p028.confirmed:'+uid,String(time));}catch{}
    setConfirmedAt(time);setConfirmedCount(count);
  };
  const [verifiedBackup,setVerifiedBackup]=useState<VaultData|null>(null);
  const [progress,setProgress]=useState<SyncProgress|null>(null);
  const reportProgress=(p:SyncProgress)=>{
    if(p.phase!=='confirmed')diagnosticStep.current=p.phase;
    setProgress(p);
  };
  const observe=(transport:IncrementalTransport):IncrementalTransport=>({...transport,report:reportProgress});
  const [cloudPassword,setCloudPassword]=useState(''),[oldPassword,setOldPassword]=useState(''),
    [newPassword,setNewPassword]=useState(''),[repeatPassword,setRepeatPassword]=useState('');
  const [conflict,setConflict]=useState<ConflictView|null>(null),[choices,setChoices]=useState<Record<string,'local'|'remote'>>({});
  const [history,setHistory]=useState<Checkpoint[]>([]);
  const [recovery,setRecovery]=useState<VaultData[]>([]);
  const [legacy,setLegacy]=useState<LegacyItem[]>([]),[legacyId,setLegacyId]=useState(''),[legacyPassword,setLegacyPassword]=useState('');
  const legacyAccess=(connection:Awaited<ReturnType<typeof incrementalLabConnection>>,uid:string)=>{
    const archive=async()=>{
      if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
      const saved=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalLegacyArchives','root'));
      if(saved.exists())return saved.data() as LegacyArchive;
      return {chunkHead:null,envelope:null} satisfies LegacyArchive;
    };
    return {legacyHistory:async()=>{
      const a=await archive(),items:LegacyItem[]=a.envelope?[{id:'legacy',createdAt:a.envelope.updatedAt}]:[];
      let cursor=a.chunkHead;
      for(let n=0;cursor && n<10;n++) {const page=await listChunkMetadataPage(connection.db,uid,cloudUid,cursor);
        items.push(...page.entries);cursor=page.next;}
      // Older incremental installations may have no archive document. The
      // immutable legacy generations remain readable without a callable.
      if(!items.length){
        const generations=await getDocsFromServer(query(collection(connection.db,'vaults',uid,'generations'),orderBy('updatedAt','desc'),limit(30)));
        items.push(...generations.docs.map(d=>({id:'legacy:'+d.id,createdAt:d.data().updatedAt?.toMillis?.()??0})));
        const stages=await getDocsFromServer(query(collection(connection.db,'vaults',uid,'chunkStaging'),orderBy('createdAt','desc'),limit(100)));
        items.push(...stages.docs.filter(d=>d.data().state==='committed').map(d=>({id:d.id,createdAt:d.data().createdAt?.toMillis?.()??0})));
      }
      return items;
    },legacyEnvelope:async(id:string)=>{
      if(id==='legacy'){const value=(await archive()).envelope;if(!value)throw Error('MISSING');return value;}
      if(id.startsWith('legacy:')){
        const value=await getDocFromServer(doc(connection.db,'vaults',uid,'generations',id.slice(7)));
        if(!value.exists())throw Error('MISSING');
        return value.data().envelope as EncryptedEnvelope;
      }
      return downloadChunkGeneration(connection.db,uid,id,cloudUid);
    }};
  };
  const historyReader=(db:Awaited<ReturnType<typeof incrementalLabConnection>>['db'],uid:string)=>async()=>{
    if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
    const result=await getDocsFromServer(query(collection(db,'vaults',uid,'incrementalCommits'),orderBy('sequence','desc'),limit(30)));
    if(cloudUid()!==uid)throw Error('ACCOUNT_CHANGED');
    return result.docs.map(d=>({root:d.data().root,sequence:d.data().sequence,createdAt:d.data().createdAt?.toMillis?.()??0} as Checkpoint));
  };
  const changeSession=(s:Session|null)=>{
    sessionRef.current=s;setSession(s);
    if(!s)latest.current.onDisconnected?.();
  };
  const confirmSession=async(s:Session)=>{
    const uid=s.identity.uid,head=await s.transport.head(),saved=await s.p.read();
    if(cloudUid()!==uid || !head || !saved?.state.base || saved.state.pending ||
      head.root.revision!==saved.state.base.root.revision || head.sequence!==saved.state.sequence)
      throw Error('SYNC_CONFIRMATION_FAILED');
    // A marker is a consequence of a verified commit, never evidence of one.
    saveLabMarker(uid,{vaultId:s.identity.vaultId,keyId:head.keyId});
    clearPendingLabMarker(uid);
    const timestamp=head.updatedAt?.toMillis?.();
    recordConfirmation(uid,saved.state.base.vault.entries.length,
      typeof timestamp==='number'&&Number.isFinite(timestamp)?timestamp:null);
    if(sessionRef.current!==s){changeSession(s);latest.current.onConnected?.();}
  };
  const persistence=(identity:SyncIdentity,uid:string):SyncPersistence=>({
    read:()=>loadSyncState(identity),write:(s,r)=>saveSyncState(identity,s,r),
    local:async()=>projectSyncImages(await latest.current.getLocal(),(await loadSyncState(identity))?.state.base?.vault??null,
      latest.current.imagePolicy??DEFAULT_IMAGE_SYNC),
    replaceLocal:async(expected,next)=>{
      const raw=await latest.current.getLocal(),base=(await loadSyncState(identity))?.state.base?.vault??null;
      const policy=latest.current.imagePolicy??DEFAULT_IMAGE_SYNC,view=await projectSyncImages(raw,base,policy);
      if(!sameValue(view,expected))throw Error('SYNC_LOCAL_CHANGED');
      await latest.current.replaceLocal(raw,await mergeSyncImages(raw,view,next,policy),uid);
    }
  });
  useEffect(()=>{
    let cancelled=false;setAuthorized(false);
    const check=()=>{if(props.uid && incrementalLabEnabled && !props.cloudFrozen)void incrementalLabConnection(props.uid)
      .then(()=>{if(!cancelled)setAuthorized(true);}).catch(()=>{});};
    check();window.addEventListener('online',check);
    return ()=>{cancelled=true;window.removeEventListener('online',check);};
  },[props.uid,props.cloudFrozen]);
  useEffect(()=>{
    if(props.cloudFrozen){changeSession(null);setStatus('');setVerifiedBackup(null);setProgress(null);}
  },[props.cloudFrozen]);
  const loadChain=async(db:Awaited<ReturnType<typeof incrementalLabConnection>>['db'],envelope:SyncKeyEnvelope,wrapping:CryptoKey,uid:string,vaultId:string,keyId:string)=>
    unwrapSyncKeyChain(envelope,wrapping,uid,vaultId,keyId,async id=>{
      const s=await getDocFromServer(doc(db,'vaults',uid,'incrementalKeys',id));if(!s.exists())throw Error('SYNC_KEY_MISSING');
      return s.data() as SyncKeyEnvelope;
    });
  useEffect(()=>{changeSession(null);setConflict(null);setChoices({});setHistory([]);setRecovery([]);setLegacy([]);setLegacyId('');setLegacyPassword('');setCloudPassword('');setNeedsCloudPassword(false);setVerifiedBackup(null);setProgress(null);setStatus('');},[props.uid]);
  const execute=async(fn:()=>Promise<void>)=>{
    if(busyRef.current)return false;
    busyRef.current=true;setBusy(true);setProgress(null);diagnosticStep.current='operation';
    try{await fn();return true;}catch(error){
      const diagnostic=safeSyncDiagnostic(error,diagnosticStep.current);
      logSyncDiagnostic(diagnostic);
      if(diagnostic.code==='SYNC_HEAD_INVALID')changeSession(null);
      setProgress(null);setStatus(diagnostic.message+' ['+diagnostic.step+' / '+diagnostic.code+']');return false;
    }
    finally{busyRef.current=false;setBusy(false);}
  };
  const sync=async(s:Session,automatic=false)=>{
    if(cloudUid()!==s.identity.uid)throw Error('ACCOUNT_CHANGED');
    if(automatic && !await cloudNetworkAllowed(wifiOnlyEnabled()))throw Error('SYNC_NETWORK_WAIT');
    const guard=()=>{if(automatic && !latest.current.autoAllowed)throw Error('SYNC_PAUSED');};
    const t:IncrementalTransport={report:reportProgress,head:()=>{guard();return s.transport.head();},fetch:r=>{guard();return s.transport.fetch(r);},
      fetchRevision:r=>{guard();return s.transport.fetchRevision(r);},stage:o=>{guard();return s.transport.stage(o);},
      stageVerified:s.transport.stageVerified?o=>{guard();return s.transport.stageVerified!(o);}:undefined,
      activate:(r,e,b)=>{guard();return s.transport.activate(r,e,b);}};
    const removals=await readIncrementalRemovals(s.identity.uid);
    const result=await runIncrementalSync(s.identity,t,s.p,{removals});
    if(result.status==='conflict') {
      setConflict({conflicts:result.conflicts,preview:result.preview,local:result.local,head:result.head});setChoices({});
      setStatus('Konflikt erkannt. Bitte die Versionen auswählen.');
      return false;
    } else {await confirmSession(s);setConflict(null);setStatus('Synchronisierung serverseitig bestätigt.');return true;}
  };
  useEffect(()=>{
    const uid=props.uid;if(!uid || !incrementalLabEnabled)return;
    const savedTime=Number(localStorage.getItem('parola.p028.confirmed:'+uid));
    setConfirmedAt(Number.isFinite(savedTime)&&savedTime>0?savedTime:null);setConfirmedCount(null);
    changeSession(null);
    let cancelled=false;
    const hydrate=()=>void (async()=>{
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
      const saved=await loadSyncState(identity);
      if(!saved?.state.base || saved.state.pending || !connection.head || cancelled || cloudUid()!==uid ||
        (connection.head as {root?:{revision:string}}).root?.revision!==saved.state.base.root.revision)return;
      const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,labDeviceId(),marker.keyId,cloudUid);
      const p=persistence(identity,uid);
      if(!cancelled)await confirmSession({identity,transport,p,history:historyReader(connection.db,uid),...legacyAccess(connection,uid)});
    })().catch(error=>{if(!cancelled){
      if(import.meta.env.DEV && incrementalLabEnabled){const code=error instanceof Error?error.message:'';
        const safe=['SYNC_STATE_KEY_REQUIRED','SYNC_CONTEXT_MISMATCH','SYNC_KEY_CONTEXT','SYNC_KEY_CHAIN','SYNC_KEY_MISSING'].includes(code)?code:'HYDRATE_ERROR';
        window.dispatchEvent(new CustomEvent('parola-p017-lab-error',{detail:safe}));}
      setStatus('Gespeicherte Synchronisierung konnte nicht geöffnet werden.');
    }});
    hydrate();
    window.addEventListener('online',hydrate);
    return ()=>{cancelled=true;window.removeEventListener('online',hydrate);};
    // The wrapping key is held only while the vault is unlocked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[props.uid,props.wrappingKey,props.salt]);
  useEffect(()=>{
    const request=()=>{
      const s=sessionRef.current;
      if(!s){document.getElementById('setting-incremental')?.scrollIntoView({block:'start'});setStatus('Bitte zuerst die Verbindung mit geprüfter Sicherung einrichten.');return;}
      void execute(async()=>{await sync(s);});
    };
    window.addEventListener('parola-p028-sync',request);
    return ()=>window.removeEventListener('parola-p028-sync',request);
  });
  useEffect(()=>{
    let cancelled=false;
    if(!session){setPendingChanges(null);return;}
    void Promise.all([session.p.read(),session.p.local()]).then(([saved,local])=>{
      if(!cancelled)setPendingChanges(!saved?.state.base || !!saved.state.pending || !equalBackupValue(saved.state.base.vault,local));
    }).catch(()=>{if(!cancelled)setPendingChanges(null);});
    return ()=>{cancelled=true;};
  },[session,props.vault,props.imagePolicy,status]);
  const connect=(resumeOnly=false)=>execute(async()=>{
    const uid=latest.current.uid;if(!uid)throw Error('CONSENT_REQUIRED');
    diagnosticStep.current='connection';
    const connection=await incrementalLabConnection(uid),local=await readLocalVault();
    if(!local)throw Error('LOCAL_MISSING');
    const backupValid=!!verifiedBackup && backupMatches(verifiedBackup,await latest.current.getBackupLocal());
    // A pending marker only permits reading the existing key and encrypted outbox.
    // It never authorizes creation of a new key or a new migration.
    if(!backupValid && !pendingLabMarker(uid) && !labMarker(uid))throw Error('EXTERNAL_BACKUP_REQUIRED');
    const localWrapping=props.wrappingKey;
    await decryptVault(local,localWrapping);
    const localView=await latest.current.getLocal();
    if(needsSyncIdRepair(localView))throw Error('SYNC_ID_INVALID');
    diagnosticStep.current='marker';
    let marker=labMarker(uid)??pendingLabMarker(uid);
    if(resumeOnly && !pendingLabMarker(uid))throw Error('SYNC_RESUME_UNAVAILABLE');
    const remoteHead=connection.head as {vaultId:string;keyId:string;root:Parameters<typeof restoreIncremental>[1];sequence:number}|null;
    let baselineToken:string|null=null;
    if(!remoteHead) {
      diagnosticStep.current='legacy';
      if(await readPendingCloud(uid))throw Error('LEGACY_OUTBOX_PENDING');
      const baseline=await cloudDownload(uid);
      if(baseline) {
        if(baseline.salt!==local.salt && !cloudPassword){setNeedsCloudPassword(true);throw Error('CLOUD_PASSWORD_REQUIRED');}
        const old=await decryptVault(baseline,baseline.salt===local.salt?localWrapping:await deriveVaultKey(cloudPassword,baseline.salt)),current=await latest.current.getLocal();
        const comparable=needsSyncIdRepair(old)?await repairSyncIds(old):old;
        if(old.backupWithoutImages || !equalBackupValue(comparable.entries,current.entries) || !equalBackupValue(comparable.categories??[],current.categories??[]))throw Error('BASELINE_DIFFERENT');
        const projected=await projectSyncImages(current,null,latest.current.imagePolicy??DEFAULT_IMAGE_SYNC);
        if(!equalBackupValue(projected.entries.map(e=>e.images),old.entries.map(e=>e.images)))throw Error('SYNC_LEGACY_IMAGES_REQUIRED');
        baselineToken=`${baseline.nonce}:${baseline.updatedAt}`;
      }
    }
    if(remoteHead)marker={vaultId:remoteHead.vaultId,keyId:remoteHead.keyId};
    const vaultId=marker?.vaultId??crypto.randomUUID(),keyId=marker?.keyId??crypto.randomUUID();
    diagnosticStep.current='key';
    let keys:{master:CryptoKey;previousMasters:CryptoKey[]};
    if(marker) {
      const snap=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',keyId));
      if(!snap.exists())throw Error('SYNC_KEY_MISSING');
      const wrapped=snap.data() as SyncKeyEnvelope;
      if(wrapped.wrappingSalt!==local.salt && !cloudPassword){setNeedsCloudPassword(true);throw Error('CLOUD_PASSWORD_REQUIRED');}
      const wrapping=wrapped.wrappingSalt===local.salt?localWrapping:await deriveVaultKey(cloudPassword,wrapped.wrappingSalt);
      keys=await loadChain(connection.db,wrapped,wrapping,uid,vaultId,keyId);
    } else {
      keys={master:await createSyncKey(),previousMasters:[]};
      await stageSyncKey(connection.db,await wrapSyncKey(keys.master,localWrapping,uid,vaultId,keyId,local.salt),cloudUid);
      savePendingLabMarker(uid,{vaultId,keyId});
    }
    const identity={uid,vaultId,...keys};
    const transport=observe(incrementalTransport(connection.db,connection.functions,uid,vaultId,labDeviceId(),keyId,cloudUid));
    const p=persistence(identity,uid);
    const s={identity,transport,p,history:historyReader(connection.db,uid),...legacyAccess(connection,uid)};
    diagnosticStep.current='local-state';
    const state=await p.read();
    if(!backupValid) {
      const pending=state?.state;
      const projected=await projectSyncImages(localView,null,latest.current.imagePolicy??DEFAULT_IMAGE_SYNC);
      const reconnect=!!remoteHead && !!pending?.base && !pending.pending &&
        pending.base.root.revision===remoteHead.root.revision;
      const resume=!remoteHead && !!pending?.pending && !pending.base && !!pending.before &&
        sameValue(pending.before,projected) && sameValue(pending.pending.snapshot.vault,projected);
      if(!reconnect && !resume)
        throw Error('EXTERNAL_BACKUP_REQUIRED');
    }
    if(resumeOnly && (!state?.state.pending || remoteHead))throw Error('SYNC_RESUME_UNAVAILABLE');
    if(remoteHead && !state) {
      const restored=await restoreIncremental(identity,remoteHead.root,r=>transport.fetch(r));
      const raw=await latest.current.getLocal();
      const local=await projectSyncImages(raw,restored.vault,latest.current.imagePolicy??DEFAULT_IMAGE_SYNC);
      if(!sameValue(restored.vault,local)) {
        if(raw.entries.length || raw.categories?.length)throw Error('JOIN_REQUIRES_MATCHING_VAULT');
        await p.replaceLocal(await p.local(),restored.vault);
      }
      await p.write({base:restored,sequence:remoteHead.sequence,pending:null,expected:null,baseline:null,before:null},null);
    }
    diagnosticStep.current='sync';
    if(!remoteHead && !state) {
      const result=await runIncrementalSync(identity,transport,p,{initial:{baseline:baselineToken,verified:true,externalBackupConfirmed:true}});
      if(result.status!=='synced')throw Error('SYNC_CONFLICT_REQUIRED');
    } else if(!await sync(s)){changeSession(s);return;}
    diagnosticStep.current='confirmation';
    await confirmSession(s);
    setStatus('Synchronisierung serverseitig bestätigt.');setCloudPassword('');setNeedsCloudPassword(false);
  });
  const attemptedResume=useRef<string|null>(null);
  useEffect(()=>{
    if(!props.uid || !authorized || props.cloudFrozen || attemptedResume.current===props.uid)return;
    if(!pendingLabMarker(props.uid))return;
    attemptedResume.current=props.uid;
    void connect(true);
    // Resume only an already authorized, unchanged and encrypted pending plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[props.uid,authorized,props.cloudFrozen]);
  const repairIds=()=>execute(async()=>{
    const uid=latest.current.uid;if(!uid || !verifiedBackup)throw Error('EXTERNAL_BACKUP_REQUIRED');
    const original=await latest.current.getLocal();
    if(!backupMatches(verifiedBackup,await latest.current.getBackupLocal()))throw Error('EXTERNAL_BACKUP_REQUIRED');
    const connection=await incrementalLabConnection(uid);
    if(connection.head || await readPendingCloud(uid))throw Error('SYNC_ID_REPAIR_CLOUD_ACTIVE');
    const marker=labMarker(uid)??pendingLabMarker(uid);
    if(marker){
      const snap=await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',marker.keyId));
      if(!snap.exists())throw Error('SYNC_KEY_MISSING');
      const wrapped=snap.data() as SyncKeyEnvelope;
      if(wrapped.wrappingSalt!==props.salt)throw Error('CLOUD_PASSWORD_REQUIRED');
      const keys=await loadChain(connection.db,wrapped,props.wrappingKey,uid,marker.vaultId,marker.keyId);
      if(await loadSyncState({uid,vaultId:marker.vaultId,...keys}))throw Error('SYNC_ID_REPAIR_CLOUD_ACTIVE');
    }
    const repaired=await repairSyncIds(original);
    if(cloudUid()!==uid || !equalBackupValue(original,await latest.current.getLocal()))throw Error('SYNC_LOCAL_CHANGED');
    await latest.current.replaceLocal(original,repaired,uid);
    if(!equalBackupValue(repaired,await latest.current.getLocal()))throw Error('SYNC_ID_REPAIR_VERIFY');
    setVerifiedBackup(null);changeSession(null);
    setStatus('IDs lokal repariert und Inhalt geprüft. Bitte eine neue externe Sicherung prüfen.');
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
  },[session,props.vault,props.autoAllowed,props.cloudFrozen,props.imagePolicy,props.syncPreferencesVersion,conflict]);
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
    const prior=await restoreIncremental(s.identity,head.root,r=>s.transport.fetch(r));
    const nextIdentity={uid,vaultId:s.identity.vaultId,...newKeys};
    const plan=await planIncremental(nextIdentity,prior.vault,prior,{},true);
    for(const object of plan.objects)await s.transport.stage(object);
    const verified=await restoreIncremental(nextIdentity,plan.snapshot.root,r=>s.transport.fetch(r));
    if(!sameValue(verified.vault,prior.vault))throw Error('ROTATION_VERIFY');
    try {if(!s.transport.rotate)throw Error();await s.transport.rotate(plan.snapshot.root,head.root.revision,keyId);}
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
  const t=backupText(currentLanguage());
  const labels=cloudStatusText(currentLanguage()),controls=cloudControlText(currentLanguage());
  const reconnectAvailable=!!(props.cloudActive && props.uid && labMarker(props.uid));
  return <section id="setting-incremental" tabIndex={-1} className="settings-card cloud-sync-panel"><h2>{incrementalEmulatorLab?'P0.17 · Isoliertes Synchronisierungslabor':controls.title} <SettingInfo name="incremental" english={english}/></h2>
    <div className="sync-status-card" role="status">
      {session&&<strong>{labels.connected}</strong>}
      <p>{labels.last} · {confirmedAt?new Date(confirmedAt).toLocaleString(currentLanguage()):'—'}</p>
      <p>{labels.count} · {confirmedCount??'—'}</p>
      <p>{pendingChanges===true?labels.pending:pendingChanges===false?labels.current:labels.unknown}</p>
    </div>
    {!session && !props.cloudActive && <p>{incrementalEmulatorLab?'Nur für synthetische Daten im lokalen Firebase-Emulator.':'Für dieses Konto freigegeben. Vor der Migration eine externe Sicherung prüfen.'}</p>}
    {!session && reconnectAvailable && <button type="button" className="secondary-btn" disabled={busy}
      onClick={()=>void connect()}>Synchronisierung verbinden</button>}
    {!session && needsCloudPassword&&<label>Cloud-Master-Passwort<input type="password" autoComplete="off" value={cloudPassword} onChange={e=>setCloudPassword(e.target.value)}/></label>}
    {!session && !reconnectAvailable && <>
      <ExternalBackupCheck getLocal={()=>latest.current.getBackupLocal()} onVerified={setVerifiedBackup} onExport={props.onExportBackup}/>
      {needsSyncIdRepair(props.vault)&&<div className="info-panel">
        <p role="status">ID-Prüfung · ungültige Einträge {inspectSyncIds(props.vault).invalidEntries} · ungültige Kategorien {inspectSyncIds(props.vault).invalidCategories} · doppelte IDs {inspectSyncIds(props.vault).duplicateIds} · unklare oder fehlende Eltern {inspectSyncIds(props.vault).ambiguousParents+inspectSyncIds(props.vault).missingParents}</p>
        <button type="button" disabled={busy||!verifiedBackup||!!(inspectSyncIds(props.vault).ambiguousParents+inspectSyncIds(props.vault).missingParents)}
          onClick={()=>void repairIds()}>IDs nach geprüfter Sicherung reparieren</button>
      </div>}
      {props.uid && pendingLabMarker(props.uid) && <button type="button" className="secondary-btn" disabled={busy}
        onClick={()=>void connect(true)}>Sichere Aktivierung fortsetzen</button>}
      <div className="backup-step"><span className="backup-step-number">3</span><div><strong>{t.activate}</strong>
        <button type="button" className="primary-btn" disabled={busy||!verifiedBackup||!props.uid||(needsCloudPassword&&!cloudPassword)}
          onClick={()=>void connect()}>{t.activate}</button></div></div></>}
    {progress&&<div className="sync-progress" role="status">
      <strong>{{upload:'Verschlüsselte Segmente übertragen',verify:'Segmente prüfen',activate:'Cloud-Stand bestätigen',confirmed:'Cloud-Stand bestätigt'}[progress.phase]}</strong>
      <progress value={progress.done} max={Math.max(1,progress.total)}/>
      <small>{progress.done}/{progress.total} Segmente · {progress.entries} geänderte Einträge · {progress.attachments} Anhänge</small>
      <details><summary>{controls.details}</summary>
        <small>Verschlüsselte Nutzdaten im Plan: {progress.ciphertextChars.toLocaleString()} Base64-Zeichen</small>
      </details>
    </div>}
    {session && <div><button type="button" className="primary-btn" disabled={busy} onClick={()=>void execute(async()=>{await sync(session);})}>{controls.sync}</button> <SettingInfo name="single" english={english}/></div>}
    {session && <details className="sync-advanced"><summary>Lokale Wiederaufnahme</summary><div><button type="button" disabled={busy} onClick={()=>void execute(async()=>{
      const saved=await session.p.read();setRecovery((saved?.state.recovery??[]).map(r=>r.plan.snapshot.vault));
      setStatus('Lokal gespeicherte Wiederaufnahme-Pläne geprüft.');
    })}>Lokale Wiederaufnahme anzeigen</button>
      {recovery.map((vault,index)=><button key={index} type="button" disabled={busy} onClick={()=>void execute(async()=>{
        const envelope=await encryptVault(vault,props.wrappingKey,props.salt);
        if(!sameValue(await decryptVault(envelope,props.wrappingKey),vault))throw Error('EXPORT_VERIFY');
        await saveStreamBackup(newBackupFilename('parola'),vault,props.wrappingKey,props.salt);
        setStatus('Verschlüsselter Export angefordert.');
      })}>Wiederaufnahme {index+1} verschlüsselt exportieren</button>)}
    </div></details>}
    {session && props.rotateLocalPassword && <details><summary>Master-Passwort und Datenschlüssel wechseln</summary><SettingInfo name="master" english={english}/>
      <label>Bisheriges Master-Passwort<input type="password" autoComplete="off" value={oldPassword} onChange={e=>setOldPassword(e.target.value)}/></label>
      <label>Neues Master-Passwort<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>
      <label>Neues Passwort wiederholen<input type="password" autoComplete="new-password" value={repeatPassword} onChange={e=>setRepeatPassword(e.target.value)}/></label>
      <button type="button" disabled={busy || !!conflict || !oldPassword || !!validateNewMasterPassword(newPassword,repeatPassword)} onClick={()=>void rotate()}>Schlüsselwechsel bestätigen</button>
    </details>}
    {session && <details className="sync-advanced"><summary>Sicherungshistorie und Wiederherstellung</summary><div><button type="button" disabled={busy} onClick={()=>void execute(async()=>{
      if(await sync(session)){setHistory(await session.history());setStatus('Vollständiger Cloud-Stand bestätigt.');}
    })}>Vollständigen Cloud-Stand sichern</button>
      <button type="button" disabled={busy} onClick={()=>void execute(async()=>setHistory(await session.history()))}>Sicherungshistorie laden</button> <SettingInfo name="history" english={english}/> <SettingInfo name="restore" english={english}/>
      {history.map(h=><div key={h.root.revision}>Revision {h.sequence} · {new Date(h.createdAt).toLocaleString()}
        <button type="button" disabled={busy} onClick={()=>void execute(async()=>{
          const restored=await restoreIncremental(session.identity,h.root,r=>session.transport.fetch(r));
          const envelope=await encryptVault(restored.vault,props.wrappingKey,props.salt);
          if(!sameValue(await decryptVault(envelope,props.wrappingKey),restored.vault))throw Error('EXPORT_VERIFY');
          await saveStreamBackup(newBackupFilename('parola'),restored.vault,props.wrappingKey,props.salt);
          setStatus('Verschlüsselter Sicherungsexport angefordert.');
        })}>Vollständig prüfen und exportieren</button></div>)}
    </div></details>}
    {session && <details className="sync-advanced"><summary>Frühere Sicherungen</summary><div><button type="button" disabled={busy} onClick={()=>void execute(async()=>setLegacy(await session.legacyHistory()))}>Frühere P0.16-Sicherungen laden</button>
      {legacy.map(item=><button key={item.id} type="button" onClick={()=>{setLegacyId(item.id);setLegacyPassword('');}}>
        {new Date(item.createdAt).toLocaleString()}</button>)}
      {legacyId && <><label>Passwort dieser Sicherung<input type="password" autoComplete="off" value={legacyPassword} onChange={e=>setLegacyPassword(e.target.value)}/></label>
        <button type="button" disabled={busy || !legacyPassword} onClick={()=>void execute(async()=>{
          const entered=legacyPassword;setLegacyPassword('');const env=await session.legacyEnvelope(legacyId);
          await decryptVault(env,await deriveVaultKey(entered,env.salt));
          await saveLegacyBackup(newBackupFilename('parola'),env);
          setLegacyId('');setStatus('Historische Sicherung geprüft. Verschlüsselter Export angefordert.');
        })}>Prüfen und verschlüsselt exportieren</button></>}
    </div></details>}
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
      onClick={()=>void execute(async()=>{const result=await resolveIncrementalSync(session.identity,session.transport,session.p,conflict.local,conflict.head,choices,await readIncrementalRemovals(session.identity.uid));
        if(result.status==='conflict'){setConflict({conflicts:result.conflicts,preview:result.preview,local:result.local,head:result.head});setChoices({});throw Error('SYNC_CONFLICT_REQUIRED');}
        await confirmSession(session);setConflict(null);setStatus('Konfliktentscheidung serverseitig bestätigt.');})}>Auswahl speichern</button></div>}
    <p role="status">{busy?'Wird geprüft …':status}</p>
  </section>;
}
