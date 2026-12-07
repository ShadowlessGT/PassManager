import { Capacitor, registerPlugin } from '@capacitor/core';
import type { WifiSecurity, NetworkDraft } from './networkEntries';
import { wifiConnectionError } from './networkEntries';
export type CurrentWifi = { status:'ok'|'permission'|'unavailable'|'disconnected'; ssid?:string; security?:WifiSecurity };
export type WifiConnectStatus = 'saved'|'exists'|'cancelled'|'failed'|'invalid'|'unsupported'|'unavailable'|'unconfirmed';
const Wifi=registerPlugin<{
 current(options:{requestPermission:boolean}):Promise<CurrentWifi>;
 openSettings():Promise<{status:string}>;
 connect(options:{ssid:string;security:WifiSecurity;password:string;hidden:boolean}):Promise<{status:WifiConnectStatus}>;
}>('ParolaWifi');
export const supportsCurrentWifi=()=>Capacitor.getPlatform()==='android';
export async function openWifiSettings():Promise<boolean>{
 if(!supportsCurrentWifi())return false;
 try{return (await Wifi.openSettings()).status==='opened';}catch{return false;}
}
export async function connectWifi(d:NetworkDraft):Promise<WifiConnectStatus>{
 if(!supportsCurrentWifi())return 'unsupported';
 if(wifiConnectionError(d))return 'invalid';
 try{return (await Wifi.connect({ssid:d.ssid,security:d.security,password:d.password,hidden:d.hidden})).status;}
 catch{return 'unavailable';}
}
export async function currentWifi(requestPermission=false):Promise<CurrentWifi>{
  if(!supportsCurrentWifi())return {status:'unavailable'};
  try{return await Wifi.current({requestPermission});}catch{return {status:'unavailable'};}
}
