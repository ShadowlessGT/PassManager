import {useEffect,useState} from 'react';
import {CapacitorUpdater} from '@capgo/capacitor-updater';
import {otaSupported} from './otaClient';

export function AboutParola({version}:{version:{name:string;code:string}}){
  const [web,setWeb]=useState(otaSupported()?'Wird geprüft …':'Web-Bundle');
  useEffect(()=>{
    let active=true;
    if(otaSupported())void CapacitorUpdater.current().then(v=>{
      if(active)setWeb(v.bundle.version||'Integriertes Bundle');
    }).catch(()=>{if(active)setWeb('Nicht ermittelt');});
    return ()=>{active=false;};
  },[]);
  return <div className="about-details">
    <dl><dt>App</dt><dd>Parola Password Manager</dd>
      <dt>Version</dt><dd>{version.name} ({version.code})</dd>
      <dt>Web-Version</dt><dd>{web}</dd></dl>
    <details><summary>Update-Informationen</summary><p>App-Updates werden über Google Play bereitgestellt. Die angezeigte Web-Version bezeichnet das aktive App-Bundle.</p></details>
    <a href="https://parola.shadowless-studios.eu/privacy.html" target="_blank" rel="noreferrer">Datenschutz</a>
    <a href="https://shadowless-studios.eu/impressum.html" target="_blank" rel="noreferrer">Support und Kontakt</a>
    <a href="https://parola.shadowless-studios.eu/terms.html" target="_blank" rel="noreferrer">Nutzungs- und Lizenzbedingungen</a>
  </div>;
}
