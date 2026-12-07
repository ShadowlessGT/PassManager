import { Capacitor, registerPlugin } from '@capacitor/core';
import type { WifiSecurity } from './networkEntries';
export type CurrentWifi = { status:'ok'|'permission'|'unavailable'|'disconnected'; ssid?:string; security?:WifiSecurity };
const Wifi=registerPlugin<{current(options:{requestPermission:boolean}):Promise<CurrentWifi>}>('ParolaWifi');
export const supportsCurrentWifi=()=>Capacitor.getPlatform()==='android';
export async function currentWifi(requestPermission=false):Promise<CurrentWifi>{
  if(!supportsCurrentWifi())return {status:'unavailable'};
  try{return await Wifi.current({requestPermission});}catch{return {status:'unavailable'};}
}
