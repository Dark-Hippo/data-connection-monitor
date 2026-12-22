# Data Connection Monitor API

This is the API for the Data Connection Monitor project. It is a .NET Core 10.0 Web API project that reads the status of the data connection from files and serves it to the UI via web sockets.

## Installation

It's a simple dotnet core web API. Clone the repo, build it and run it. I have it running in a docker container running on a spare Raspberry Pi.

## Usage

Use the [root README](../README.md) for Compose and dev container commands. The production API is internal to the Compose network on port 5000; Nginx forwards the browser's relative API and SignalR routes. For direct development diagnostics, opt in to the loopback-only port in `docker-compose.dev.yml`.

When running the API directly from this project directory, use `ASPNETCORE_ENVIRONMENT=Development dotnet run` to select the development file paths. The standard ASP.NET configuration providers load appsettings and environment-specific configuration, then environment variables. Use the `Config__` prefix for nested settings, for example `Config__DisconnectionsFile=data/custom.csv`. Coordinate file paths with the monitor.

CORS is not enabled. A browser connects through the same origin; SignalR requests with an Origin must match the original request scheme, hostname and effective port. Non-browser clients without Origin are permitted for diagnostics. This is not authentication and the deployment is intended for a trusted LAN.

Requires a volume to be mapped to the container directory `/app/data` to provide the data files.

## API Endpoints

- `GET /api/disconnections`: Returns a JSON list of disconnections with start timestamps and durations (in seconds).
- `GET /api/lastsuccessfulconnection`: Returns `{ "time": "2026-01-01 12:34:56" }`, using the monitor's recorded local date and time, or `{ "time": null }` if no timestamp has been recorded. The response is not cached.

## Manual speed tests

See [root README](../README.md#manual-broadband-speed-tests) for explicit opt-in settings and the allowed dashboard origin. The API uses the published LibreSpeed CLI binary with a fixed configured server ID. There is no automatic scheduler.

- `GET /api/speedtests/status`: enabled/ready/running state, configured server ID, last completion and cooldown timestamp.
- `POST /api/speedtests/run`: queue one test, returning 202 with a status URL. Requires a matching Origin and `X-Speed-Test-Request: 1` header. Disabled or unapproved requests return 403, a simultaneous request returns 409, cooldown returns 429, and unavailable history returns 503.
- `GET /api/speedtests/latest`: latest completed attempt, including failures, or 404 if empty.
- `GET /api/speedtests?limit=20`: chronological history (optional limit 1–1000 returns the most recent attempts).

For example, from the trusted LAN with its configured origin:

```bash
curl -X POST -H 'Origin: http://localhost' -H 'X-Speed-Test-Request: 1' \
  http://localhost/api/speedtests/run
curl http://localhost/api/speedtests/status
```

Run requests never supply a server URL or arbitrary command flags. The service is single-instance, runs one child process at a time, kills it on timeout/shutdown, and restores the cooldown from persisted completion time when restarted. The CSV uses decimal Mbps, byte counts, UTC timestamps, and nullable fields for unavailable metrics (LibreSpeed does not provide packet loss). No client IP address, raw CLI output or share link is stored. Failed attempts have `Success=false` and no fabricated zero readings. A failure to write history disables new runs until the API is restarted after correcting the problem.

## SignalR Hubs

### DisconnectionsHub

- `/disconnections-hub`: This hub is responsible for providing data on the last successful connection and current connection status.

#### Methods

- `GetCurrentConnectionStatus`: Returns `Connected`, `Retrying` or `Disconnected` when there is a fresh, valid monitor heartbeat, otherwise `MonitorUnavailable`. Call on connection and reconnection before relying on live updates.

#### Events

- `LastSuccessfulConnection`: This event is raised when the last successful connection changes.

- `CurrentConnectionStatus`: This event is raised when the effective connection status changes, including heartbeat expiry and recovery.

## Monitor heartbeat

The monitor atomically rewrites `currentStatus.txt` after every completed ping iteration, including failed pings. The API uses the file's UTC modification time as the heartbeat and checks it every second. A missing, unreadable, malformed or expired file produces `MonitorUnavailable` rather than an internet-outage status. Repeated writes with the same effective status do not produce new SignalR broadcasts.

The default timeout is 20 seconds (`Config:MonitorHeartbeatTimeoutSeconds` in appsettings). It must allow for the ping timeout plus the interval between pings and a reasonable margin. Override it via `Config__MonitorHeartbeatTimeoutSeconds`, including when invoking Docker Compose, for example:

```bash
Config__MonitorHeartbeatTimeoutSeconds=30 docker compose up -d api
```

Deploy the monitor and API from the same version: older monitor builds do not update the status file throughout an outage. No migration of the output files is necessary. The last successful ping and historical outage data are independent of heartbeat expiry.
