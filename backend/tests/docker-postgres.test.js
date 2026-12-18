'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {containerName,verifyEndpoint}=require('../scripts/migration/docker-postgres');
function fixture(){return {
  state:{postgresContainer:'attend-postgres',identity:{host:'localhost',port:4829},localAddresses:[{address:'127.0.0.1',family:4}]},
  row:{server_port:5432,server_address:'172.18.0.3',listen_addresses:'*'},
  metadata:{running:true,mode:'bridge',ports:{'5432/tcp':[{HostIp:'127.0.0.1',HostPort:'4829'}]},networks:{bridge:{IPAddress:'172.18.0.3',GlobalIPv6Address:''}}}
};}
test('explicit Docker mode verifies private host mapping and actual server address with internal wildcard listener',async()=>{
  const {state,row,metadata}=fixture();let calls=0;
  const result=await verifyEndpoint(state,row,async name=>{calls++;assert.equal(name,'attend-postgres');return metadata;});
  assert.equal(calls,1);assert.equal(result.publishedLoopbackOnly,true);assert.equal(result.serverAddressMatched,true);
  const {argumentsFor}=require('../scripts/migration/server');
  assert.equal(argumentsFor(['preflight']).postgresContainer,'');
  assert.equal(argumentsFor(['preflight','--postgres-container','attend-postgres']).postgresContainer,'attend-postgres');
});
test('Docker mode rejects public bindings, different containers/ports, stopped containers and unverifiable metadata',async()=>{
  for(const mutate of [
    f=>{f.metadata.ports['5432/tcp'][0].HostIp='0.0.0.0';},
    f=>{f.metadata.ports['5432/tcp'][0].HostIp='::';},
    f=>{f.metadata.ports['5432/tcp'].push({HostIp:'192.0.2.1',HostPort:'5432'});},
    f=>{f.metadata.ports['5432/tcp'][0].HostPort='5432';},
    f=>{f.row.server_address='172.18.0.4';},
    f=>{f.row.server_address=null;},
    f=>{f.metadata.running=false;},f=>{f.metadata.mode='host';},
    f=>{f.metadata.mode='container:other';},f=>{f.metadata.networks={};},
    f=>{f.metadata.ports={};},f=>{f.row.server_port=0;},
    f=>{f.state.localAddresses=[];}
  ]){
    const f=fixture();mutate(f);
    await assert.rejects(()=>verifyEndpoint(f.state,f.row,async()=>f.metadata),{code:'SERVER_MIGRATION_CHECK'});
  }
});
test('container names cannot inject Docker arguments or shell commands',()=>{
  for(const value of ['--help','a;id','a b','../other','',undefined])assert.throws(()=>containerName(value));
  assert.equal(containerName('attend-postgres'),'attend-postgres');
});
test('Docker metadata failure stops preflight without assuming safe networking',async()=>{
  const {state,row}=fixture();
  await assert.rejects(()=>verifyEndpoint(state,row,async()=>{throw new Error('No Docker access');}),/No Docker access/);
});

test('PostgreSQL host extraction removes inet masks and still rejects a different container address',async()=>{
  const {PGlite}=require('@electric-sql/pglite');
  const db=new PGlite();
  try {
    const {state,row,metadata}=fixture();
    for(const [input,address] of [['172.18.0.3/32','172.18.0.3'],['::1/128','::1'],['127.0.0.1/32','127.0.0.1']]) {
      const result=await db.query('SELECT host($1::inet) AS address',[input]);
      assert.equal(result.rows[0].address,address);
    }
    const result=await db.query("SELECT host('172.18.0.3/32'::inet) AS server_address");
    row.server_address=result.rows[0].server_address;
    assert.equal((await verifyEndpoint(state,row,async()=>metadata)).serverAddressMatched,true);
    row.server_address=(await db.query("SELECT host('172.18.0.4/32'::inet) AS address")).rows[0].address;
    await assert.rejects(()=>verifyEndpoint(state,row,async()=>metadata),/does not match/);
  }finally{await db.close();}
});
