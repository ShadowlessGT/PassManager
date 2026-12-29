'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {requireMigrationAdmin,validateChange,validateUid}=require('./cloudFormatAccess');
test('migration administration requires a dedicated server-issued claim',()=>{
  for(const request of [{},{auth:{uid:'user',token:{passmanagerAdmin:true}}},
    {auth:{uid:'user',token:{parolaCloudMigrationAdmin:'true'}}}])
    assert.throws(()=>requireMigrationAdmin(request),/ADMIN_REQUIRED/);
  assert.equal(requireMigrationAdmin({auth:{uid:'operator',token:{parolaCloudMigrationAdmin:true}}}),'operator');
});
test('reject invalid targets, states and missing revisions',()=>{
  for(const uid of ['../other','a/b','',null])assert.throws(()=>validateUid(uid),/INVALID_CHANGE/);
  for(const change of [{uid:'test',state:'legacy',expectedRevision:0},
    {uid:'test',state:'enabled'},{uid:'test',state:'enabled',expectedRevision:-1}])
    assert.throws(()=>validateChange(change),/INVALID_CHANGE/);
  assert.doesNotThrow(()=>validateChange({uid:'test-uid',state:'enabled',expectedRevision:0}));
});
