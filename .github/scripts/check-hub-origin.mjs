import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { request } from 'node:http';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1');
const foreignOrigin = 'https://untrusted.example';
const sameOrigin = base.origin;
const alternatePort = base.port === '4321' ? '4322' : '4321';
const invalidOrigins = [
  foreignOrigin,
  'http://untrusted.example',
  `http://${base.hostname}:${alternatePort}`,
  `https://${base.host}`,
  'null',
  `${sameOrigin}/untrusted-path`,
];

// Use a real HTTP upgrade with a browser-style Origin header. The built-in
// Node WebSocket client normally omits Origin; checking HTTP negotiation
// alone would not prove that an actual WebSocket upgrade is rejected.
function upgradeStatus(origin) {
  return new Promise((resolve, reject) => {
    const url = new URL('/disconnections-hub', base);
    const headers = {
      Connection: 'Upgrade',
      Upgrade: 'websocket',
      'Sec-WebSocket-Version': '13',
      'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
    };
    if (origin !== undefined) headers.Origin = origin;

    const req = request(url, { headers }, response => {
      response.resume();
      resolve(response.statusCode);
    });
    req.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve(response.statusCode);
    });
    req.setTimeout(5000, () => req.destroy(new Error('WebSocket upgrade timed out')));
    req.on('error', reject);
    req.end();
  });
}

async function negotiate(origin) {
  const headers = origin === undefined ? {} : { Origin: origin };
  const response = await fetch(new URL('/disconnections-hub/negotiate?negotiateVersion=1', base),
    { method: 'POST', headers, signal: AbortSignal.timeout(5000) });
  return response;
}

// The API is intentionally still available through the reverse proxy, but
// untrusted browser origins must not get CORS read permission.
const crossOriginResponse = await fetch(new URL('/api/disconnections', base), {
  headers: { Origin: foreignOrigin },
  signal: AbortSignal.timeout(5000),
});
assert.equal(crossOriginResponse.status, 200);
assert.equal(crossOriginResponse.headers.get('access-control-allow-origin'), null);
assert.equal(crossOriginResponse.headers.get('access-control-allow-credentials'), null);
const history = await crossOriginResponse.json();
assert.equal(history.length, 1);
assert.equal(history[0].duration, 30, 'Config__DisconnectionsFile override was not applied');

for (const origin of [foreignOrigin, `http://${base.hostname}:${alternatePort}`]) {
  const preflight = await fetch(new URL('/api/disconnections', base), {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);
  await preflight.arrayBuffer();

  const response = await fetch(new URL('/api/disconnections', base), {
    headers: { Origin: origin },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  await response.arrayBuffer();
}

for (const origin of [sameOrigin, undefined]) {
  const response = await negotiate(origin);
  assert.equal(response.status, 200, 'Negotiation should accept ' + origin);
  assert.ok((await response.json()).availableTransports.some(item => item.transport === 'WebSockets'));
  assert.equal(await upgradeStatus(origin), 101, 'Upgrade should accept ' + origin);
}

// Explicit and implicit default HTTP ports describe the same origin.
if (!base.port) {
  assert.equal(await upgradeStatus(`http://${base.hostname}:80`), 101);
}

for (const origin of invalidOrigins) {
  const response = await negotiate(origin);
  assert.equal(response.status, 403, 'Negotiation should reject ' + origin);
  await response.arrayBuffer();
  assert.equal(await upgradeStatus(origin), 403, 'Upgrade should reject ' + origin);
}

// Multiple or opaque origins must not be accepted as same-origin.
assert.equal(await upgradeStatus([sameOrigin, foreignOrigin]), 403);

console.log('Verified config override, no wildcard CORS and same-origin SignalR negotiation and WebSocket upgrades through ' + sameOrigin);
