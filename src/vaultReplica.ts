import { Capacitor, registerPlugin } from '@capacitor/core';
import type { EncryptedEnvelope } from './crypto';

type Replica = {
  openForensic():Promise<void>;
  save(options:{envelope:string}):Promise<{id:string}>;
  list():Promise<{ids:string[]}>;
  read(options:{id:string}):Promise<{envelope:string}>;
  prune(options:{ids:string[];protectedIds:string[];salt:string}):Promise<void>;
};
const replica=registerPlugin<Replica>('ParolaVaultReplica');
export const replicaAvailable=()=>Capacitor.getPlatform()==='android' && Capacitor.isPluginAvailable('ParolaVaultReplica');
export async function saveReplica(envelope:EncryptedEnvelope) {
  if(Capacitor.getPlatform()==='android' && !replicaAvailable()) throw new Error('Native Sicherung nicht verfügbar.');
  if(replicaAvailable()) return (await replica.save({envelope:JSON.stringify(envelope)})).id;
  return null;
}
export async function listReplicas():Promise<string[]> {
  if(Capacitor.getPlatform()==='android' && !replicaAvailable()) throw new Error('Nativer Speicher nicht verfügbar.');
  return replicaAvailable() ? (await replica.list()).ids : [];
}
export async function readReplica(id:string):Promise<EncryptedEnvelope> {
  return JSON.parse((await replica.read({id})).envelope) as EncryptedEnvelope;
}
export async function pruneReplicas(ids:string[],protectedIds:string[],salt?:string):Promise<void> {
  if(!salt || !replicaAvailable())throw new Error('Native Aufbewahrungsprüfung fehlt.');
  for(let i=0;i<ids.length;i+=256)await replica.prune({ids:ids.slice(i,i+256),protectedIds,salt});
}

export async function openNativeForensic():Promise<void> {
  if(!replicaAvailable())throw new Error('Nativer Notfallzugriff nicht verfügbar.');
  await replica.openForensic();
}
