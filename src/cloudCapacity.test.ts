import {afterEach,describe,expect,it,vi} from 'vitest';
import {MAX_VAULT_CIPHERTEXT} from './vaultLimits';

afterEach(()=>{vi.unstubAllEnvs();vi.resetModules();});
describe('cloud capacity configuration',()=>{
  it('keeps the legacy document limit when chunking is disabled',async()=>{
    vi.stubEnv('VITE_P016_CHUNKED_CLOUD','false');
    const {checkCloudCapacity}=await import('./chunkedCloud');
    expect(()=>checkCloudCapacity(899999)).not.toThrow();
    expect(()=>checkCloudCapacity(900000)).toThrow('CLOUD_TOO_LARGE');
  });
  it('requires the server backend when chunking is enabled',async()=>{
    vi.stubEnv('VITE_P016_CHUNKED_CLOUD','true');
    vi.stubEnv('VITE_DELETE_ACCOUNT_BACKEND','');
    const {checkCloudCapacity}=await import('./chunkedCloud');
    expect(()=>checkCloudCapacity(100)).toThrow('CLOUD_BACKEND_REQUIRED');
  });
  it('accepts the exact chunk limit and rejects the next character',async()=>{
    vi.stubEnv('VITE_P016_CHUNKED_CLOUD','true');
    vi.stubEnv('VITE_DELETE_ACCOUNT_BACKEND','functions');
    const {checkCloudCapacity}=await import('./chunkedCloud');
    expect(()=>checkCloudCapacity(MAX_VAULT_CIPHERTEXT)).not.toThrow();
    expect(()=>checkCloudCapacity(MAX_VAULT_CIPHERTEXT+1)).toThrow('CLOUD_TOO_LARGE');
  });
});
