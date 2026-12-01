'use strict';
// Мінімальний аналог fetch для головного процесу Electron.
// У Electron 25+ є net.fetch; в Electron 22 (остання лінія з підтримкою Windows 7/8/8.1) його немає,
// тому там використовуємо net.request. Обидва шляхи йдуть через мережевий стек Chromium (проксі системи, сертифікати).

function requestFetch(net, url, opts) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, v) => { if (!done) { done = true; fn(v); } };
    let req;
    try {
      req = net.request({ url, method: 'GET' });
    } catch (e) {
      return reject(e);
    }
    const headers = (opts && opts.headers) || {};
    Object.keys(headers).forEach((k) => { try { req.setHeader(k, headers[k]); } catch (e) { /* заборонений заголовок */ } });
    if (opts && opts.signal) {
      const onAbort = () => { finish(reject, new Error('aborted')); try { req.abort(); } catch (e) { /* ignore */ } };
      if (opts.signal.aborted) return onAbort();
      opts.signal.addEventListener('abort', onAbort);
    }
    req.on('response', (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(Buffer.from(c)));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        finish(resolve, { status: res.statusCode, text: async () => body });
      });
      res.on('error', (e) => finish(reject, e));
    });
    req.on('error', (e) => finish(reject, e));
    req.end();
  });
}

function makeFetch(net) {
  if (typeof net.fetch === 'function') return (u, o) => net.fetch(u, o);
  return (u, o) => requestFetch(net, u, o);
}

module.exports = { makeFetch, requestFetch };
