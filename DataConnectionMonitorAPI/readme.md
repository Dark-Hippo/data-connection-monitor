# Data Connection Monitor API

This is the API for the Data Connection Monitor project. It is a .NET Core 10.0 Web API project that reads the status of the data connection from files and serves it to the UI via web sockets.

## Installation

It's a simple dotnet core web API. Clone the repo, build it and run it. I have it running in a docker container running on a spare Raspberry Pi.

## Usage

Run the program, call the endpoints and SignalR methods, do something with the data.

Requires a volume to be mapped to the container directory `/app/data` to provide the data files.

## API Endpoints

- `GET /api/disconnections`: Returns a JSON list of disconnections with start timestamps and durations (in seconds).
- `GET /api/lastsuccessfulconnection`: Returns `{ "time": "2026-01-01 12:34:56" }`, using the monitor's recorded local date and time, or `{ "time": null }` if no timestamp has been recorded. The response is not cached.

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
