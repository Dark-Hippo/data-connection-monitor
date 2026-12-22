import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

const base = "http://127.0.0.1";
const endpoint = (suffix = "") => base + "/api/speedtests" + suffix;
const headers = { Origin: base, "X-Speed-Test-Request": "1" };
const get = async (suffix = "") => {
  const response = await fetch(endpoint(suffix), { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  return response.json();
};
const post = (overrides = headers, url = endpoint("/run")) =>
  fetch(url, { method: "POST", headers: overrides, signal: AbortSignal.timeout(5000) });

async function until(read, condition, timeout = 30_000) {
  const stop = Date.now() + timeout;
  while (Date.now() < stop) {
    try {
      const response = await read();
      if (condition(response)) return response;
    } catch { /* Allow for API recreation and Docker DNS refresh. */ }
    await delay(200);
  }
  throw new Error("Timed out waiting for speed test API state");
}

const ready = (enabled = true) => until(() => get("/status"), s => s.ready && s.enabled === enabled);
const complete = (previous) => until(() => get("/status"), s => !s.running && s.lastCompletedAt !== previous);
const waitCooldown = () => until(() => get("/status"), s => !s.running &&
  (!s.nextAllowedAt || Date.parse(s.nextAllowedAt) <= Date.now()));

if (process.argv[2] === "disabled") {
  const status = await ready(false);
  assert.equal(status.enabled, false);
  assert.equal((await post()).status, 403);
  assert.deepEqual(await get(), []);
  console.log("Speed tests are disabled by default.");
  process.exit(0);
}

if (process.argv[2] === "restart") {
  const status = await ready();
  assert.equal(status.enabled, true);
  const results = await get();
  assert.equal(results.length, 6);
  assert.equal(results[0].downloadMbps, 92.98);
  assert.equal(results[0].serverName, "London, England (Clouvider)");
  assert.equal(results[0].provider, null);
  assert.equal(results.at(-1).success, false);
  assert.equal(status.lastCompletedAt, results.at(-1).finishedAt);
  assert.equal(Date.parse(status.nextAllowedAt) - Date.parse(status.lastCompletedAt), 2000);
  console.log("Verified CSV round trip and restart history/cooldown.");
  process.exit(0);
}

const initial = await ready();
assert.equal(initial.enabled, true);
assert.equal(initial.serverId, 49);
assert.deepEqual(await get(), []);
assert.equal((await fetch(endpoint("/latest"))).status, 404);
assert.equal((await post({ Origin: "https://evil.invalid", "X-Speed-Test-Request": "1" })).status, 403);
assert.equal((await post({ "X-Speed-Test-Request": "1" })).status, 403);
assert.equal((await post({ Origin: base })).status, 403);
// A matching Host/Origin pair alone is not enough (DNS rebinding).
const reboundStatus = await new Promise((resolve, reject) => {
  const req = request(endpoint("/run"), {
    method: "POST",
    headers: { Origin: "http://unapproved.invalid", Host: "unapproved.invalid", "X-Speed-Test-Request": "1" }
  }, res => { res.resume(); resolve(res.statusCode); });
  req.setTimeout(5000, () => req.destroy(new Error("DNS rebinding guard check timed out")));
  req.on("error", reject);
  req.end();
});
assert.equal(reboundStatus, 403);
await writeFile("output/speedtest-fixture-mode", "success");
const requests = await Promise.all([post(), post()]);
assert.deepEqual(requests.map(r => r.status).sort(), [202, 409]);
const accepted = requests.find(r => r.status === 202);
assert.ok(accepted.headers.get("location").endsWith("/status"));
await complete(initial.lastCompletedAt);
assert.equal((await post()).status, 429);
const result = await get("/latest");
assert.equal(result.success, true);
assert.equal(result.downloadMbps, 92.98);
assert.equal(result.uploadMbps, 91.24);
assert.equal(result.pingMs, 15.45);
assert.equal(result.jitterMs, 0.52);
assert.equal(result.packetLossPercent, null);
assert.equal(result.bytesReceived, 181318924);
assert.equal(result.bytesSent, 178028544);
assert.equal(result.serverName, "London, England (Clouvider)");
assert.equal(result.serverUrl, "https://lon.speedtest.clouvider.net/backend");
assert.equal(result.provider, null);
assert.equal(result.serverId, 49);
assert.ok(Date.parse(result.finishedAt) >= Date.parse(result.startedAt));
assert.ok(!Object.hasOwn(result, "ip"));
assert.deepEqual(await get("?limit=1"), [result]);

for (const [mode, expected] of [
  ["nonzero", /code 7/],
  ["malformed", /invalid JSON/],
  ["empty", /exactly one/],
  ["zero", /unsuccessful transfer/],
  ["timeout", /timed out/]
]) {
  await waitCooldown();
  await writeFile("output/speedtest-fixture-mode", mode);
  const previous = await get("/status");
  assert.equal((await post()).status, 202);
  await complete(previous.lastCompletedAt);
  const failed = await get("/latest");
  assert.equal(failed.success, false);
  assert.equal(failed.downloadMbps, null);
  assert.equal(failed.uploadMbps, null);
  assert.match(failed.errorMessage, expected);
}
assert.equal((await get()).length, 6);
assert.equal((await get("?limit=2")).length, 2);
assert.equal((await fetch(endpoint("?limit=0"))).status, 400);
console.log("Verified fixture parsing, guards, concurrency, cooldown, failure and timeout handling.");
