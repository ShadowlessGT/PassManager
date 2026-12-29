import {describe,it,expect,vi} from 'vitest';
import {syncPendingCloud} from './cloudSync';
import type {EncryptedEnvelope} from './crypto';
const env=(n:number):EncryptedEnvelope=>({v:1,iterations:600000,salt:'synthetic',nonce:String(n),ciphertext:'synthetic-'+n,updatedAt:n});
const pending={uid:'owner',envelope:env(2),expectedRevision:'1:1',sourceNonce:'local',count:1};
function ports() {
  let remote:EncryptedEnvelope|null=env(1);
  const p={allowed:()=>true,local:async()=>({...env(1),nonce:'local'}),download:async()=>remote,
    upload:vi.fn(async(e:EncryptedEnvelope)=>{remote=e;}),verified:vi.fn(),acknowledge:vi.fn(async()=>{})};
  return {p,setRemote:(e:EncryptedEnvelope|null)=>{remote=e;}};
}
describe('automatic cloud outbox',()=>{
  it('retains an offline job and retries it after restart',async()=>{
    const {p}=ports();
    p.upload.mockRejectedValueOnce(new Error('offline'));
    await expect(syncPendingCloud(pending,p)).rejects.toThrow('offline');
    expect(p.acknowledge).not.toHaveBeenCalled();
    await syncPendingCloud(pending,p);
    expect(p.verified).toHaveBeenCalledWith(pending.envelope,1);
    expect(p.acknowledge).toHaveBeenCalledWith(pending,'2:2');
  });
  it('rejects stale local and remote revisions and never acknowledges',async()=>{
    const {p,setRemote}=ports();setRemote(env(3));
    await expect(syncPendingCloud(pending,p)).rejects.toThrow('CLOUD_CONFLICT');
    expect(p.upload).not.toHaveBeenCalled();expect(p.acknowledge).not.toHaveBeenCalled();
  });
  it('does not acknowledge after an account change during upload',async()=>{
    const {p}=ports();let allowed=true;p.allowed=()=>allowed;
    p.upload.mockImplementationOnce(async()=>{allowed=false;});
    await expect(syncPendingCloud(pending,p)).rejects.toThrow('ACCOUNT_CHANGED');
    expect(p.acknowledge).not.toHaveBeenCalled();
  });
  it('rejects corrupted ciphertext even with a matching revision',async()=>{
    const {p,setRemote}=ports();setRemote({...env(2),ciphertext:'corrupted'});
    await expect(syncPendingCloud(pending,p)).rejects.toThrow('CLOUD_INTEGRITY');
    expect(p.acknowledge).not.toHaveBeenCalled();
  });
});
