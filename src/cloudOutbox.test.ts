import {describe,it,expect} from 'vitest';
import {appendCloudJob,acknowledgeCloudJob,outboxJobs} from './cloudOutbox';
import type {PendingCloudBackup} from './storage';
const job=(n:number,count=1):PendingCloudBackup=>({uid:'owner',count,sourceNonce:'local'+n,expectedRevision:'remote',
  envelope:{v:1,iterations:600000,salt:'synthetic',nonce:'n'+n,ciphertext:'cipher'+n,updatedAt:n}});
describe('durable ordered cloud outbox',()=>{
  it('keeps offline changes across serialization and chains confirmed revisions',()=>{
    let q=appendCloudJob(undefined,job(1));
    q=appendCloudJob(q,job(2));q=appendCloudJob(q,job(3));
    q=JSON.parse(JSON.stringify(q));
    expect(q.jobs.map(j=>j.expectedRevision)).toEqual(['remote','n1:1','n2:2']);
    const next=acknowledgeCloudJob(q,job(1),'n1:1')!;
    expect(next.jobs.map(j=>j.envelope.nonce)).toEqual(['n2','n3']);
    expect(acknowledgeCloudJob(next,job(1),'n1:1')!.jobs).toHaveLength(2);
  });
  it('migrates a single job, rejects other accounts and bounds the queue',()=>{
    expect(outboxJobs(job(1))).toEqual([job(1)]);
    expect(()=>appendCloudJob(job(1),{...job(2),uid:'other'})).toThrow('CLOUD_OUTBOX_INVALID');
    let q=appendCloudJob(undefined,job(1));
    for(let i=2;i<=32;i++)q=appendCloudJob(q,job(i));
    expect(()=>appendCloudJob(q,job(33))).toThrow('CLOUD_OUTBOX_FULL');
  });
  it('never replaces a populated backup with an empty vault',()=>{
    const q=appendCloudJob(appendCloudJob(undefined,job(1)),job(2,0));
    const next=appendCloudJob(q,job(3));
    expect(next.jobs.map(j=>j.count)).toEqual([1,1]);
    expect(next.jobs[1].expectedRevision).toBe('n1:1');
  });
});
