import type {PendingCloudBackup} from './storage';
import {vaultRevision} from './cloudSafety';

export type CloudOutbox = {format:'parola-outbox-v2'; jobs:PendingCloudBackup[]};
const MAX_JOBS=32;
const MAX_CIPHERTEXT=256*1024*1024;

/** Accept the previous single-job format without discarding it. */
export function outboxJobs(value:CloudOutbox|PendingCloudBackup|undefined):PendingCloudBackup[] {
  if(!value)return [];
  if('format' in value) {
    if(value.format!=='parola-outbox-v2' || !Array.isArray(value.jobs))throw new Error('CLOUD_OUTBOX_INVALID');
    return value.jobs;
  }
  if(!value.envelope)throw new Error('CLOUD_OUTBOX_INVALID');
  return [value];
}

export function appendCloudJob(value:CloudOutbox|PendingCloudBackup|undefined,job:PendingCloudBackup):CloudOutbox {
  const jobs=[...outboxJobs(value)];
  if(jobs.some(j=>j.uid!==job.uid))throw new Error('CLOUD_OUTBOX_INVALID');
  if(jobs.some(j=>j.envelope.nonce===job.envelope.nonce))return {format:'parola-outbox-v2',jobs};
  // An empty vault is never uploaded over a populated backup. A later
  // nonempty edit can supersede this deliberately blocked tail.
  if(jobs.length && jobs[jobs.length-1].count===0)jobs.pop();
  const tail=jobs[jobs.length-1];
  const next={...job,expectedRevision:tail?vaultRevision(tail.envelope):job.expectedRevision};
  const size=jobs.reduce((n,j)=>n+j.envelope.ciphertext.length,0)+next.envelope.ciphertext.length;
  if(jobs.length>=MAX_JOBS || size>MAX_CIPHERTEXT)throw new Error('CLOUD_OUTBOX_FULL');
  return {format:'parola-outbox-v2',jobs:[...jobs,next]};
}

export function acknowledgeCloudJob(value:CloudOutbox|PendingCloudBackup|undefined,sent:PendingCloudBackup,
  revision:string):CloudOutbox|null {
  const jobs=outboxJobs(value);
  if(!jobs.length)return null;
  if(jobs[0].envelope.nonce!==sent.envelope.nonce)return {format:'parola-outbox-v2',jobs};
  const rest=jobs.slice(1);
  if(rest.length)rest[0]={...rest[0],expectedRevision:revision};
  return rest.length?{format:'parola-outbox-v2',jobs:rest}:null;
}
