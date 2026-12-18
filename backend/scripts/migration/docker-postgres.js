'use strict';
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
function fail(message){throw Object.assign(new Error(message),{code:'SERVER_MIGRATION_CHECK'});}
function containerName(value){
  if(typeof value!=='string'||! /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(value))fail('Use a literal local PostgreSQL container name');
  return value;
}
async function inspectContainer(name) {
  containerName(name);
  // Request only network metadata: never read/print container environment secrets.
  const format='{"running":{{json .State.Running}},"mode":{{json .HostConfig.NetworkMode}},"ports":{{json .NetworkSettings.Ports}},"networks":{{json .NetworkSettings.Networks}}}';
  try {
    const {stdout}=await execFile('docker',['--host','unix:///var/run/docker.sock','inspect','--type','container','--format',format,name],
      {timeout:5000,maxBuffer:1024*1024,env:{...process.env,DOCKER_CONTEXT:'',DOCKER_HOST:'unix:///var/run/docker.sock'}});
    return JSON.parse(stdout);
  }catch {fail('Cannot inspect the named container through the local Docker socket; verify Docker CLI and existing socket permissions. No automatic privilege escalation attempted');}
}
async function verifyEndpoint(state,row,inspect=inspectContainer) {
  const name=containerName(state.postgresContainer),metadata=await inspect(name);
  if(metadata.running!==true||!metadata.mode||['host','none'].includes(metadata.mode)||metadata.mode.startsWith('container:'))fail('PostgreSQL container must be running with its own published-port network');
  const port=Number(row.server_port);
  if(!Number.isInteger(port)||port<1||port>65535)fail('Cannot verify PostgreSQL container port');
  const bindings=metadata.ports?.[port+'/tcp'];
  if(!Array.isArray(bindings)||!bindings.length||bindings.some(b=>!['127.0.0.1','::1'].includes(b.HostIp)))fail('PostgreSQL Docker port must be published exclusively on loopback; wildcard or public bindings are forbidden');
  const transportHost=state.identity.host==='localhost'?state.localAddresses?.[0]?.address:state.identity.host;
  if(!bindings.some(b=>b.HostIp===transportHost&&Number(b.HostPort)===state.identity.port))fail('Configured PostgreSQL endpoint does not match the named container loopback port mapping');
  const addresses=Object.values(metadata.networks||{}).flatMap(n=>[n.IPAddress,n.GlobalIPv6Address]).filter(Boolean);
  if(!require('node:net').isIP(row.server_address)||!addresses.includes(row.server_address))fail('Connected PostgreSQL server address does not match the named container');
  return {container:name,hostPort:state.identity.port,containerPort:port,publishedLoopbackOnly:true,serverAddressMatched:true};
}
module.exports={containerName,inspectContainer,verifyEndpoint};
