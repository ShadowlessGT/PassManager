import type {EncryptedEnvelope} from './crypto';
import type {PendingCloudBackup} from './storage';
import {vaultRevision} from './cloudSafety';

type SyncPorts={
  allowed:()=>boolean;
  local:()=>Promise<EncryptedEnvelope|null>;
  download:()=>Promise<EncryptedEnvelope|null>;
  upload:(envelope:EncryptedEnvelope,expected:string|null)=>Promise<void>;
  verified:(envelope:EncryptedEnvelope,count:number)=>void;
  acknowledge:(pending:PendingCloudBackup,revision:string)=>Promise<void>;
};
export function sameEncryptedEnvelope(a:EncryptedEnvelope,b:EncryptedEnvelope):boolean {
  return a.v===b.v && a.iterations===b.iterations && a.salt===b.salt && a.nonce===b.nonce &&
    a.updatedAt===b.updatedAt && a.ciphertext===b.ciphertext;
}

/** An outbox entry is acknowledged only after the server returns the same revision. */
export async function syncPendingCloud(pending:PendingCloudBackup,ports:SyncPorts):Promise<void> {
  const allowed=()=>{if(!ports.allowed())throw new Error('ACCOUNT_CHANGED');};
  allowed();
  if(!pending.count)throw new Error('CLOUD_EMPTY');
  const latest=pending.latestSourceNonce??pending.sourceNonce;
  if(!latest || (await ports.local())?.nonce!==latest)throw new Error('CLOUD_CONFLICT');
  allowed();
  let remote=await ports.download();
  if(vaultRevision(remote)!==vaultRevision(pending.envelope)) {
    if(vaultRevision(remote)!==pending.expectedRevision)throw new Error('CLOUD_CONFLICT');
    allowed();
    await ports.upload(pending.envelope,pending.expectedRevision);
    allowed();
    remote=await ports.download();
  }
  const revision=vaultRevision(remote);
  if(!remote || !revision || revision!==vaultRevision(pending.envelope))throw new Error('CLOUD_CONFIRMATION_FAILED');
  if(!sameEncryptedEnvelope(remote,pending.envelope))throw new Error('CLOUD_INTEGRITY');
  allowed();
  ports.verified(remote,pending.count);
  await ports.acknowledge(pending,revision);
}
