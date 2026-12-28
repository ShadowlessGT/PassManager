import {describe,it,expect,vi} from 'vitest';
import {encryptVault,deriveVaultKey,newSalt} from './crypto';
import {blankEntry,newVault} from './types';
import {verifyCloudVault} from './cloudSafety';
import {createLocalVault} from './storage';
describe('P0 recovery',()=>{
 it('decrypts synthetic backup without mutating envelope; rejects wrong password',async()=>{
 const salt=newSalt(),password='synthetic recovery password';
 const vault={...newVault(),entries:[{...blankEntry(),password:'dummy-secret'}]};
 const env=await encryptVault(vault,await deriveVaultKey(password,salt),salt);
 const before=JSON.stringify(env);
 expect(await verifyCloudVault(env,password)).toEqual(vault);
 await expect(verifyCloudVault(env,'wrong')).rejects.toThrow();
 expect(JSON.stringify(env)).toBe(before);
 });
 it.each([1,2])('blocks creation with %i existing records',async(count)=>{
 const add=vi.fn();const req={result:count,onsuccess:()=>{}};
 const tx={objectStore:()=>({count:()=>{queueMicrotask(()=>req.onsuccess());return req;},add}),abort:()=>tx.onabort(),onabort:()=>{},error:null};
 const open={result:{transaction:()=>tx,close:()=>{}},onsuccess:()=>{}};
 vi.stubGlobal('indexedDB',{open:()=>{queueMicrotask(()=>open.onsuccess());return open;}});
 try{await expect(createLocalVault({} as never)).rejects.toThrow();expect(add).not.toHaveBeenCalled();}finally{vi.unstubAllGlobals();}
 });
 it('blocks creation on database open failure',async()=>{
 const req={error:new Error('disk error'),onerror:()=>{}};
 vi.stubGlobal('indexedDB',{open:()=>{queueMicrotask(()=>req.onerror());return req;}});
 try{await expect(createLocalVault({} as never)).rejects.toThrow('disk error');}finally{vi.unstubAllGlobals();}
 });
});
