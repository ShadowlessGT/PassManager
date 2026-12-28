import {useEffect,useState} from 'react';
import {readLocalVault,listLocalSnapshots} from './storage';
import {listReplicas,replicaAvailable} from './vaultReplica';

export function StorageStatus({revision,entryCount}:{revision:unknown;entryCount:number}) {
  const [status,setStatus]=useState<{saved:number;snapshot:number;count:number;native:number;error:boolean}|null>(null);
  useEffect(()=>{
    let active=true;
    void Promise.all([readLocalVault(),listLocalSnapshots(),listReplicas()]).then(([current,snapshots,native])=>{
      if(active)setStatus({saved:current?.updatedAt??0,snapshot:snapshots[0]?.createdAt??0,
        count:snapshots.length,native:native.length,error:false});
    }).catch(()=>{if(active)setStatus({saved:0,snapshot:0,count:0,native:0,error:true});});
    return ()=>{active=false;};
  },[revision]);
  const date=(n:number)=>n?new Date(n).toLocaleString():'Keine bestaetigte Speicherung';
  return <section className="settings-card">
    <h2>Speicher- und Sicherungsstatus</h2>
    {status&&<>
      <p>Lokale Speicherung {date(status.saved)}</p>
      <p>Letzte lokale Sicherung {date(status.snapshot)}</p>
      <p>Lokale Wiederherstellungspunkte {status.count}</p>
      {replicaAvailable()&&<p>Native Sicherungsgenerationen {status.native}</p>}
      <p>Eintraege im Tresor {entryCount}</p>
      {status.error&&<p role="alert">Speicherstatus konnte nicht gelesen werden.</p>}
      <p role="status">Eine externe Sicherung als verschluesselte Datei wird empfohlen.</p>
    </>}
  </section>;
}
