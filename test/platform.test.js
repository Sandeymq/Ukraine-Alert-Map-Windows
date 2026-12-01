'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { winInfo, parseRelease } = require('../src/platform');
const { makeFetch } = require('../src/netfetch');

test('Windows version detection maps os.release() to a style and capabilities', () => {
  const cases = [
    ['6.1.7601', 'win7', false, false],
    ['6.2.9200', 'win8', false, false],
    ['6.3.9600', 'win8', false, false],
    ['10.0.10240', 'win10', true, false],
    ['10.0.19045', 'win10', true, false],
    ['10.0.22000', 'win11', true, false],
    ['10.0.22621', 'win11', true, true],
    ['10.0.26100', 'win11', true, true]
  ];
  for (const [rel, style, toasts, material] of cases) {
    const i = winInfo(rel, 'win32');
    assert.equal(i.style, style, rel + ' → style');
    assert.equal(i.toasts, toasts, rel + ' → toasts');
    assert.equal(i.supportsMaterial, material, rel + ' → Acrylic/Mica');
  }
});

test('garbage input and other platforms never claim Windows features', () => {
  assert.deepEqual(parseRelease('nonsense'), { major: 0, minor: 0, build: 0 });
  assert.equal(winInfo('', 'win32').style, 'win7');
  const linux = winInfo('6.8.0-45-generic', 'linux');
  assert.equal(linux.toasts, false);
  assert.equal(linux.supportsMaterial, false);
  assert.equal(linux.isWin, false);
});

// ---- makeFetch ----
function fakeNet(script) {
  const calls = [];
  return {
    calls,
    request: (opts) => {
      const req = new EventEmitter();
      req.headers = {};
      req.opts = opts;
      req.setHeader = (k, v) => { if (k === 'Host') throw new Error('forbidden'); req.headers[k] = v; };
      req.abort = () => { req.aborted = true; };
      req.end = () => { calls.push(req); setImmediate(() => script(req)); };
      return req;
    }
  };
}
const respond = (status, chunks) => (req) => {
  const res = new EventEmitter();
  req.emit('response', Object.assign(res, { statusCode: status }));
  for (const c of chunks) res.emit('data', Buffer.from(c));
  res.emit('end');
};

test('Electron 22 path (no net.fetch): net.request is wrapped into a fetch-like object', async () => {
  const net = fakeNet(respond(200, ['{"a":', '"б"}']));
  const f = makeFetch(net);
  const r = await f('https://neptun.in.ua/x', { headers: { 'User-Agent': 'UA', Host: 'evil' } });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '{"a":"б"}', 'chunks are joined and decoded as UTF-8');
  assert.equal(net.calls[0].headers['User-Agent'], 'UA');
  assert.equal(net.calls[0].headers.Host, undefined, 'a forbidden header is skipped, not fatal');
});

test('Electron 22 path: HTTP errors keep their status, network errors reject, abort cancels the request', async () => {
  const f404 = makeFetch(fakeNet(respond(404, ['{}'])));
  assert.equal((await f404('https://neptun.in.ua/x')).status, 404);
  const fErr = makeFetch(fakeNet((req) => req.emit('error', new Error('ECONNRESET'))));
  await assert.rejects(() => fErr('https://neptun.in.ua/x'), /ECONNRESET/);
  const net = fakeNet(() => { /* відповіді не буде */ });
  const ctrl = new AbortController();
  const p = makeFetch(net)('https://neptun.in.ua/x', { signal: ctrl.signal });
  await new Promise((r) => setImmediate(r));
  ctrl.abort();
  await assert.rejects(() => p, /aborted/);
  assert.equal(net.calls[0].aborted, true);
});

test('modern Electron path: net.fetch is used when it exists', async () => {
  let used = null;
  const f = makeFetch({ fetch: async (u) => { used = u; return { status: 200, text: async () => 'ok' }; } });
  assert.equal(await (await f('https://neptun.in.ua/y')).text(), 'ok');
  assert.equal(used, 'https://neptun.in.ua/y');
});
