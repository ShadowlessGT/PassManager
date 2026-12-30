import assert from 'node:assert/strict';
import {createServer} from 'vite';

const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try {
  const {safeSyncDiagnostic}=await server.ssrLoadModule('/src/syncDiagnostics.ts');
  const secret='synthetic-sensitive-value';
  for(const error of [Error(secret),{code:secret,message:secret},{code:'firestore/permission-denied',message:secret}]){
    const result=safeSyncDiagnostic(error,'sync');
    assert.ok(!JSON.stringify(result).includes(secret));
  }
  assert.equal(safeSyncDiagnostic({code:'firestore/permission-denied'},'sync').code,'permission-denied');
  assert.equal(safeSyncDiagnostic({name:'OperationError',message:secret},'key').code,'SYNC_DECRYPT_FAILED');
  assert.equal(safeSyncDiagnostic(Error('SYNC_CONFIRMATION_FAILED'),'confirmation').code,'SYNC_CONFIRMATION_FAILED');
  const storage=new Map();
  globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const {pendingLabMarker,savePendingLabMarker,clearPendingLabMarker}=await server.ssrLoadModule('/src/incrementalLab.ts');
  const marker={vaultId:'vault-1',keyId:'key-1'};
  savePendingLabMarker('test-owner',marker);
  assert.deepEqual(pendingLabMarker('test-owner'),marker);
  assert.equal(pendingLabMarker('other'),null);
  clearPendingLabMarker('test-owner');
  assert.equal(pendingLabMarker('test-owner'),null);
  storage.set('parola.p017.pending:test-owner','{"vaultId":"!","keyId":"key"}');
  assert.throws(()=>pendingLabMarker('test-owner'));
  console.log('P026 diagnostic redaction and pending marker tests passed.');
} finally {await server.close();}
