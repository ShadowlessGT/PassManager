import {describe,it,expect,vi} from 'vitest';
import {prepareUpdateRecovery} from './updateSafety';
import type {EncryptedEnvelope} from './crypto';
const vault:EncryptedEnvelope={v:1,iterations:600000,salt:'synthetic',nonce:'n',ciphertext:'encrypted',updatedAt:1};
function ports(){return {inspect:async()=> 'existing',read:vi.fn(async()=>vault),save:vi.fn(async()=> 'id'),readReplica:async()=>vault};}
describe('update recovery preflight',()=>{
  it('requires a separately readable copy of the unchanged active vault',async()=>{
    await expect(prepareUpdateRecovery(ports())).resolves.toBeUndefined();
  });
  it('blocks a damaged store before writing',async()=>{
    const p=ports();p.inspect=async()=> 'corrupt';
    await expect(prepareUpdateRecovery(p)).rejects.toThrow('UPDATE_STORAGE_UNVERIFIED');
    expect(p.save).not.toHaveBeenCalled();
  });
  it('blocks corrupted copies and concurrent changes',async()=>{
    const p=ports();p.readReplica=async()=>({...vault,ciphertext:'changed'});
    await expect(prepareUpdateRecovery(p)).rejects.toThrow('UPDATE_BACKUP_UNVERIFIED');
    const q=ports();q.read.mockResolvedValueOnce(vault).mockResolvedValueOnce({...vault,nonce:'new'});
    await expect(prepareUpdateRecovery(q)).rejects.toThrow('UPDATE_VAULT_CHANGED');
  });
});
