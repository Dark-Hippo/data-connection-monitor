import { renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const statusFile = 'output/currentStatus.txt';
const temporaryFile = 'output/.currentStatus.smoke.tmp';
const heartbeatTimeoutMs = Number(process.env.Config__MonitorHeartbeatTimeoutSeconds ?? '20') * 1000;
const unavailable = 'MonitorUnavailable';
const websocketUrl = 'ws://127.0.0.1/disconnections-hub';
const delimiter = String.fromCharCode(30);
const messages = [];

// Match the monitor's atomic status writes; the API and UI run without the
// actual monitor so the test is independent of an external DNS server.
function writeStatus(status) {
  writeFileSync(temporaryFile, status + '\n');
  renameSync(temporaryFile, statusFile);
}

writeStatus('Connected');
const staleTime = new Date(Date.now() - heartbeatTimeoutMs - 2000);
utimesSync(statusFile, staleTime, staleTime);

const socket = new WebSocket(websocketUrl);
let socketError;
let closed = false;
let nextInvocationId = 0;
let heartbeatTimer;
let timestampTimer;
let keepAliveTimer;

socket.addEventListener('open', () => {
  socket.send(JSON.stringify({ protocol: 'json', version: 1 }) + delimiter);
});
socket.addEventListener('message', ({ data }) => {
  for (const record of data.split(delimiter).filter(Boolean)) {
    messages.push(JSON.parse(record));
  }
});
socket.addEventListener('error', () => {
  socketError = new Error('SignalR WebSocket failed');
});
socket.addEventListener('close', () => {
  closed = true;
});

async function waitForMessage(predicate, description, since = 0, timeout = 12000) {
  const deadline = Date.now() + timeout;
  do {
    if (socketError) throw socketError;
    if (closed) throw new Error('WebSocket closed before ' + description);
    const message = messages.slice(since).find(predicate);
    if (message) return message;
    await delay(25);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + description);
}

function isStatusEvent(message) {
  return message.type === 1 && message.target === 'CurrentConnectionStatus';
}

async function waitForStatus(status, since = 0) {
  return waitForMessage(
    message => isStatusEvent(message) && message.arguments[0] === status,
    'status ' + status, since, heartbeatTimeoutMs + 8000
  );
}

async function snapshot(expected) {
  const invocationId = String(++nextInvocationId);
  socket.send(JSON.stringify({
    type: 1, invocationId, target: 'GetCurrentConnectionStatus', arguments: []
  }) + delimiter);
  const message = await waitForMessage(
    message => message.type === 3 && message.invocationId === invocationId,
    'snapshot ' + expected
  );
  assert.equal(message.error, undefined);
  assert.equal(message.result, expected);
}

try {
  const handshake = await waitForMessage(message => message.type === undefined, 'SignalR handshake');
  assert.equal(handshake.error, undefined);
  // Keep the connection active if the test uses a longer heartbeat timeout.
  keepAliveTimer = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 6 }) + delimiter);
    }
  }, 5000);

  // Even a saved Connected state must not be trusted when its heartbeat is old.
  await snapshot(unavailable);
  writeStatus('');
  await snapshot(unavailable);
  writeStatus('Not a state');
  await snapshot(unavailable);
  rmSync(statusFile);
  await snapshot(unavailable);
  writeStatus('Connected');
  const futureTime = new Date(Date.now() + 60000);
  utimesSync(statusFile, futureTime, futureTime);
  await snapshot(unavailable);

  // An active monitor keeps reporting Disconnected throughout a real outage.
  // Rewriting the same state for longer than the timeout must not turn it grey
  // or generate duplicate broadcasts.
  let since = messages.length;
  writeStatus('Disconnected');
  heartbeatTimer = setInterval(() => writeStatus('Disconnected'), 250);
  await snapshot('Disconnected');
  await waitForStatus('Disconnected', since);

  since = messages.length;
  await delay(heartbeatTimeoutMs + 1500);
  await snapshot('Disconnected');
  assert.equal(messages.slice(since).filter(isStatusEvent).length, 0,
    'Repeated disconnected heartbeats should not generate status broadcasts');

  // Stop only the heartbeat, leaving the API, UI and WebSocket running.
  clearInterval(heartbeatTimer);
  heartbeatTimer = undefined;
  since = messages.length;
  await waitForStatus(unavailable, since);
  await snapshot(unavailable);

  // Renew the SAME state to prove recovery is based on freshness, not content.
  since = messages.length;
  writeStatus('Disconnected');
  await waitForStatus('Disconnected', since);
  await snapshot('Disconnected');

  // Subsequent monitor transitions still arrive through Nginx.
  for (const state of ['Retrying', 'Connected']) {
    since = messages.length;
    writeStatus(state);
    await waitForStatus(state, since);
    await snapshot(state);
  }

  // The last successful connection remains an independent notification.
  const lastSuccessful = '2026-01-01 00:01:00';
  since = messages.length;
  timestampTimer = setInterval(() => {
    writeFileSync('output/lastSuccessfulConnection.txt', lastSuccessful + '\n');
  }, 250);
  await waitForMessage(message => message.type === 1 &&
    message.target === 'LastSuccessfulConnection' &&
    message.arguments[0].trim() === lastSuccessful, 'last successful connection event', since);

  console.log('Verified stale, missing, malformed and fresh heartbeats, outage continuity, expiry, same-state recovery and live status/timestamp events through Nginx.');
} finally {
  clearInterval(heartbeatTimer);
  clearInterval(timestampTimer);
  clearInterval(keepAliveTimer);
  socket.close();
  rmSync(temporaryFile, { force: true });
}
