import { useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Col, Row, Spinner, Table } from "react-bootstrap";

type SpeedTestResult = {
  startedAt: string;
  finishedAt: string;
  downloadMbps: number | null;
  uploadMbps: number | null;
  pingMs: number | null;
  jitterMs: number | null;
  bytesReceived: number | null;
  bytesSent: number | null;
  serverName: string | null;
  serverId: number;
  success: boolean;
  errorMessage: string | null;
};

type SpeedTestStatus = {
  enabled: boolean;
  ready: boolean;
  running: boolean;
  serverId: number;
  nextAllowedAt: string | null;
  lastCompletedAt: string | null;
  error: string | null;
};

const dateLabel = (value: string) => new Date(value).toLocaleString();
const metric = (value: number | null, unit: string) =>
  value === null ? "Unavailable" : `${value.toFixed(2)} ${unit}`;

async function loadJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
    throw new Error("Speed test API unavailable");
  return response.json() as Promise<T>;
}

export const SpeedTests = () => {
  const [status, setStatus] = useState<SpeedTestStatus>();
  const [history, setHistory] = useState<SpeedTestResult[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const requestRevision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastSeen: string | null | undefined;
    const poll = async () => {
      const revision = requestRevision.current;
      try {
        const next = await loadJson<SpeedTestStatus>("/api/speedtests/status", controller.signal);
        if (controller.signal.aborted) return;

        // Fetch history on mount or after a completed run, not on every poll.
        if (lastSeen === undefined || lastSeen !== next.lastCompletedAt) {
          const results = await loadJson<SpeedTestResult[]>("/api/speedtests?limit=20", controller.signal);
          if (controller.signal.aborted) return;
          setHistory(results);
          lastSeen = next.lastCompletedAt;
        }
        if (revision === requestRevision.current) {
          setStatus(next);
          setUnavailable(false);
        }
      } catch {
        if (!controller.signal.aborted && revision === requestRevision.current) setUnavailable(true);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, 2000);
      }
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  const nextAllowed = status?.nextAllowedAt ? new Date(status.nextAllowedAt) : null;
  const coolingDown = nextAllowed !== null && nextAllowed.getTime() > Date.now();
  const busy = submitting || status?.running === true;
  const disabled = unavailable || !status?.enabled || !status.ready || busy || coolingDown;

  const runTest = async () => {
    if (disabled) return;
    requestRevision.current++;
    setSubmitting(true);
    setMessage(null);
    try {
      const response = await fetch("/api/speedtests/run", {
        method: "POST",
        headers: { "X-Speed-Test-Request": "1" },
        signal: AbortSignal.timeout(10000)
      });
      if (response.headers.get("content-type")?.includes("application/json")) {
        const next = await response.json() as SpeedTestStatus;
        // The POST response might precede the next status poll.
        if (typeof next.running === "boolean") {
          requestRevision.current++;
          setStatus(next);
        }
      }
      if (response.status === 409) setMessage("A speed test is already running.");
      else if (response.status === 429) setMessage("Please wait for the cooldown to finish.");
      else if (!response.ok) setMessage("The API did not accept the speed test. Check the server settings.");
    } catch {
      setMessage("Could not confirm the request. The test may still be running; check the status before retrying.");
    } finally {
      setSubmitting(false);
    }
  };

  const latest = history[history.length - 1];
  const lastSuccess = [...history].reverse().find(result => result.success);

  return (
    <Card aria-labelledby="speed-tests-title">
      <Card.Body>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 className="h5 mb-0" id="speed-tests-title">Broadband speed</h2>
          <Button onClick={() => void runTest()} disabled={disabled}>
            {busy ? <><Spinner size="sm" animation="border" className="me-2" aria-hidden="true" />Running test</> : "Run speed test"}
          </Button>
        </div>
        <div aria-live="polite" className="mb-3">
          {unavailable ? (
            <Alert variant="warning" className="mb-0">Speed test API or history unavailable.</Alert>
          ) : !status ? (
            <span className="text-body-secondary">Loading speed tests...</span>
          ) : !status.enabled ? (
            <span className="text-body-secondary">Manual speed tests are disabled on the server.</span>
          ) : !status.ready ? (
            <Alert variant="warning" className="mb-0">{status.error ?? "Speed test service is not ready."}</Alert>
          ) : busy ? (
            <span className="text-body-secondary">Testing from the server. Please wait for the result.</span>
          ) : coolingDown && nextAllowed ? (
            <span className="text-body-secondary">Next test available at {nextAllowed.toLocaleTimeString()}.</span>
          ) : (
            <span className="text-body-secondary">A test briefly uses much of your available bandwidth. Server ID: {status.serverId}.</span>
          )}
        </div>
        {message && <Alert variant="warning">{message}</Alert>}
        {latest && !latest.success && (
          <Alert variant="warning">
            Last attempt failed ({dateLabel(latest.finishedAt)}): {latest.errorMessage ?? "Unknown error"}
          </Alert>
        )}
        {lastSuccess ? (
          <>
            <Row className="g-2 mb-3">
              <Col xs={6}><div className="border rounded p-2 h-100"><div className="text-body-secondary">Download</div><strong className="fs-4">{metric(lastSuccess.downloadMbps, "Mbps")}</strong></div></Col>
              <Col xs={6}><div className="border rounded p-2 h-100"><div className="text-body-secondary">Upload</div><strong className="fs-4">{metric(lastSuccess.uploadMbps, "Mbps")}</strong></div></Col>
              <Col xs={6}><div className="border rounded p-2"><div className="text-body-secondary">Latency</div><strong>{metric(lastSuccess.pingMs, "ms")}</strong></div></Col>
              <Col xs={6}><div className="border rounded p-2"><div className="text-body-secondary">Jitter</div><strong>{metric(lastSuccess.jitterMs, "ms")}</strong></div></Col>
            </Row>
            <p className="small text-body-secondary mb-2">
              Last successful test: {dateLabel(lastSuccess.finishedAt)} · {lastSuccess.serverName ?? `Server ${lastSuccess.serverId}`}
              {lastSuccess.bytesReceived !== null && lastSuccess.bytesSent !== null &&
                ` · ${((lastSuccess.bytesReceived + lastSuccess.bytesSent) / 1e6).toFixed(1)} MB transferred`}
            </p>
          </>
        ) : <p className="text-body-secondary">{latest ? "No successful tests among recent attempts." : "No speed tests recorded yet."}</p>}
        {history.length > 0 && (
          <details>
            <summary className="mb-2">Recent attempts ({history.length})</summary>
            <Table responsive size="sm" className="mb-0">
              <thead><tr><th scope="col">Finished</th><th scope="col">Download</th><th scope="col">Upload</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {[...history].reverse().map((result, index) => (
                  <tr key={`${result.startedAt}-${index}`}>
                    <td>{dateLabel(result.finishedAt)}</td>
                    <td>{result.success ? metric(result.downloadMbps, "Mbps") : "Unavailable"}</td>
                    <td>{result.success ? metric(result.uploadMbps, "Mbps") : "Unavailable"}</td>
                    <td>{result.success ? "Complete" : "Failed"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </details>
        )}
      </Card.Body>
    </Card>
  );
};
