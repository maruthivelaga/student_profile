'use strict';
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'backend');
const frontend = path.join(root, 'frontend');
const children = new Set();
const useNeon = process.argv.includes('--neon');
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.connected) {
      child.send({ stop: true });
      const timeout = setTimeout(() => child.kill(), 5000);
      timeout.unref();
    } else child.kill();
  }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop());
const build = spawn(process.execPath, [path.join(backend, 'node_modules/typescript/bin/tsc')], { cwd: backend, stdio: 'inherit' });
children.add(build);
build.once('exit', code => {
  children.delete(build);
  if (stopping) return;
  if (code !== 0) { stop(code || 1); return; }
  const api = spawn(process.execPath, [path.join(backend, useNeon ? 'scripts/neon-demo.js' : 'scripts/local-demo.js')], { cwd: backend, stdio: ['inherit', 'inherit', 'inherit', 'ipc'] });
  children.add(api);
  api.once('message', async message => {
    if (!message.ready || stopping) return;
    let existing = false;
    try {
      const response = await fetch('http://localhost:5173/student_profile/login', { signal: AbortSignal.timeout(1500) });
      existing = response.ok && (await response.text()).includes('VFSTR AEPS SYSTEM');
    } catch {}
    if (stopping) return;
    if (existing) console.log('Using the frontend already running on localhost:5173.');
    else {
      const ui = spawn(process.execPath, [path.join(frontend, 'node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', '5173', '--strictPort'], { cwd: frontend, stdio: 'inherit' });
      children.add(ui);
      ui.once('exit', code => { children.delete(ui); stop(code || 0); });
    }
    console.log('Student login: http://localhost:5173/student_profile/login');
    console.log('Counsellor login: http://localhost:5173/student_profile/counsellor/login');
    console.log('Use separate browser profiles (or an incognito window) for the two logins.');
  });
  api.once('exit', code => { children.delete(api); stop(code || 0); });
});
