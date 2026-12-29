import type {EncryptedEnvelope} from './crypto';
import {sameEncryptedEnvelope} from './cloudSync';

type UpdatePorts={inspect:()=>Promise<string>;read:()=>Promise<EncryptedEnvelope|null>;
  save:(e:EncryptedEnvelope)=>Promise<string|null>;readReplica:(id:string)=>Promise<EncryptedEnvelope>};
/** Fail closed unless a separately readable encrypted copy matches the active vault. */
export async function prepareUpdateRecovery(ports:UpdatePorts):Promise<void> {
  if(await ports.inspect()!=='existing')throw new Error('UPDATE_STORAGE_UNVERIFIED');
  const current=await ports.read();
  if(!current)throw new Error('UPDATE_STORAGE_UNVERIFIED');
  const id=await ports.save(current);
  if(!id || !sameEncryptedEnvelope(current,await ports.readReplica(id)))throw new Error('UPDATE_BACKUP_UNVERIFIED');
  const latest=await ports.read();
  if(!latest || !sameEncryptedEnvelope(current,latest))throw new Error('UPDATE_VAULT_CHANGED');
}
