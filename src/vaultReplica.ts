import { Capacitor, registerPlugin } from '@capacitor/core';
import type { EncryptedEnvelope } from './crypto';

type Replica = {
  openForensic():Promise<void>;
  save(options:{envelope:string}):Promise<{id:string}>;
  list():Promise<{ids:string[]}>;
  read(options:{id:string}):Promise<{envelope:string}>;
  purge(options:{keepSalt?:string}):Promise<void>;
};
const replica=registerPlugin<Replica>('ParolaVaultReplica');
export const replicaAvailable=()=>Capacitor.getPlatform()==='android' && Capacitor.isPluginAvailable('ParolaVaultReplica');
export async function saveReplica(envelope:EncryptedEnvelope) {
  if(Capacitor.getPlatform()==='android' && !replicaAvailable()) throw new Error('Native Sicherung nicht verfügbar.');
  if(replicaAvailable()) await replica.save({envelope:JSON.stringify(envelope)});
}
export async function listReplicas():Promise<string[]> {
  if(Capacitor.getPlatform()==='android' && !replicaAvailable()) throw new Error('Nativer Speicher nicht verfügbar.');
  return replicaAvailable() ? (await replica.list()).ids : [];
}
export async function readReplica(id:string):Promise<EncryptedEnvelope> {
  return JSON.parse((await replica.read({id})).envelope) as EncryptedEnvelope;
}
export async function purgeReplicas(keepSalt?:string) {
  if(replicaAvailable()) await replica.purge({keepSalt});
}

export async function openNativeForensic():Promise<void> {
  if(!replicaAvailable())throw new Error('Nativer Notfallzugriff nicht verfügbar.');
  await replica.openForensic();
}
