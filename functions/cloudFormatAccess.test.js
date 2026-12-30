'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {requireMigrationAdmin,requireCurrentMigrationAdmin,validateChange,validateUid}=require('./cloudFormatAccess');

test('revocation rejects even a still-valid token with an old claim',async()=>{
  const request={auth:{uid:'operator',token:{parolaCloudMigrationAdmin:true}}};
  assert.equal(await requireCurrentMigrationAdmin(request,{getUser:async()=>({customClaims:{parolaCloudMigrationAdmin:true}})}),'operator');
  for(const user of [{customClaims:{}},{disabled:true,customClaims:{parolaCloudMigrationAdmin:true}}])
    await assert.rejects(requireCurrentMigrationAdmin(request,{getUser:async()=>user}),/ADMIN_REQUIRED/);
  await assert.rejects(requireCurrentMigrationAdmin(
    {auth:{uid:'operator',token:{parolaCloudMigrationAdmin:true,auth_time:1}}},
    {getUser:async()=>({customClaims:{parolaCloudMigrationAdmin:true},tokensValidAfterTime:'1970-01-01T00:00:02Z'})}
  ),/ADMIN_REQUIRED/);
});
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
