import {Capacitor,registerPlugin} from '@capacitor/core';

const network=registerPlugin<{cloudNetwork():Promise<{wifi:boolean}>}>('ParolaVaultReplica');
const WIFI_KEY='parola.cloud-wifi-only-v1';
export function wifiOnlyEnabled():boolean {
  try{return localStorage.getItem(WIFI_KEY)==='true';}catch{return true;}
}
export function setWifiOnly(enabled:boolean):void {localStorage.setItem(WIFI_KEY,String(enabled));}
export function networkPermits(wifiOnly:boolean,online:boolean,wifi:boolean|undefined):boolean {
  return online && (!wifiOnly || wifi===true);
}
export async function cloudNetworkAllowed(wifiOnly:boolean):Promise<boolean> {
  if(!navigator.onLine)return false;
  if(!wifiOnly)return true;
  try {
    if(Capacitor.getPlatform()==='android')return networkPermits(true,true,(await network.cloudNetwork()).wifi);
    const connection=(navigator as Navigator & {connection?:{type?:string}}).connection;
    return networkPermits(true,true,connection?.type==='wifi'?true:undefined);
  }catch{return false;}
}
