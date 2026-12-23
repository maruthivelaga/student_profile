'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function apiWithFetch(fetch) {
  const source = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/utils/api.ts'), 'utf8')
    .replace('import.meta.env.VITE_API_URL', '"/fixture-api"');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function('exports', 'module', 'fetch', 'localStorage', 'Headers', compiled)(
    module.exports, module, fetch, { getItem: () => null }, Headers);
  return module.exports.apiFetch;
}

test('review refresh bypasses a cached zero while normal GET requests keep their cache', async () => {
  let pending = 0, requests = 0;
  const apiFetch = apiWithFetch(async () => {
    requests++;
    return new Response(JSON.stringify({ pending }), { status: 200 });
  });
  assert.equal((await apiFetch('/counsellor/dashboard')).pending, 0);
  pending = 2;
  assert.equal((await apiFetch('/counsellor/dashboard')).pending, 0);
  assert.equal(requests, 1);
  for (const cache of ['no-store', 'reload']) {
    assert.equal((await apiFetch('/counsellor/dashboard', { cache })).pending, 2);
  }
  assert.equal(requests, 3);
});

test('a fresh review fetch does not reuse an older request still in flight', async () => {
  let finishOld, requests = 0;
  const apiFetch = apiWithFetch(() => {
    requests++;
    if (requests === 1) return new Promise(resolve => { finishOld = resolve; });
    return Promise.resolve(new Response('{"pending":2}'));
  });
  const old = apiFetch('/counsellor/dashboard');
  const fresh = apiFetch('/counsellor/dashboard', { cache: 'no-store' });
  finishOld(new Response('{"pending":0}'));
  assert.equal((await fresh).pending, 2);
  assert.equal((await old).pending, 0);
  assert.equal(requests, 2);
});
