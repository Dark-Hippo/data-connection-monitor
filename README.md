# Internet Connection Monitor

A self-hosted monitor that records internet outages, provides a .NET API and displays history and live connection status in a React dashboard.

## Architecture

- **Monitor:** .NET console process pings external DNS addresses, appends outages to a CSV and writes the latest successful ping and current status into `./output`.
- **API:** .NET Web API reads that output directory and provides outage history, timestamps and status updates over SignalR. The current status file's modification time acts as a monitor heartbeat.
- **UI:** Vite builds the React application; Nginx serves the production build and proxies `/api/` and `/disconnections-hub` to `api:5000` on the private Compose network.

Only Nginx publishes a port in the default Compose configuration (host port 80). The API stays inside the Compose network and the monitor has no published ports.

## Local development

Open this repository in the VS Code Dev Containers extension and select **Reopen in Container**. The dev container includes .NET 10, Node 24 and Docker-in-Docker.

From the repository root **inside the dev container**:

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f monitor api ui
```

Use VS Code's **Ports** panel to open the forwarded UI at port 80 (or the local port VS Code assigned). The dev container also forwards port 5050 for optional API debugging. This is only useful if you enable the following override.

### Direct API debugging (optional)

The default Compose configuration works for local development as well as deployment. If you need to call the API directly, opt in to the local-only port:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
curl http://127.0.0.1:5050/api/disconnections
```

The direct API port binds to loopback on the Docker host (the dev container if using Docker-in-Docker), not the LAN. Use the same Compose files for subsequent management commands, or run plain `docker compose up -d` without the override to return to the default configuration.

For UI-only development using Vite hot reload, start the API with the override above, then:

```bash
cd DataConnectionMonitorUI
npm ci
API_PORT=5050 npm run dev
```

Use the forwarded Vite port (8080 by default). If running the API directly instead of via Compose, explicitly use the Development environment from its project directory: `ASPNETCORE_ENVIRONMENT=Development dotnet run`. In that case the default Vite API port is 5000.

### Avoid duplicate monitor instances

The dev container's Docker daemon is separate from Docker on the laptop. Do not run the same Compose stack against the same output directory from both environments. Two monitors can write competing heartbeat timestamps and duplicate outage records. If you have already started the stack outside the dev container, inspect `docker compose ps` and stop that stack from the same terminal/context before starting it inside the dev container.

To stop a stack without deleting its recorded output:

```bash
docker compose down
```

## Deployment on a trusted LAN

Before updating an existing installation, check its current containers and published ports, verify that the monitor is still recording pings, and back up its persistent output directory. Use the same version of all three images. For a source checkout on the Debian host, run `docker compose up -d --build` from the repository root. If using the GitHub Container Registry images and a separate deployment Compose file, update that file to match the internal API port and environment settings before redeploying.

Use only the base Compose file in production. Confirm that port 80 is the only published application port:

```bash
docker compose ps
docker compose logs --tail=20 monitor
```

Visit `http://<server-address>/` on the LAN; open and refresh the stats page, check the outage history and observe live timestamp/status changes.

**Trust boundary:** this is an unauthenticated HTTP dashboard for a trusted local network. Do not publish it on the internet or add router port forwarding. The same-origin SignalR policy and removal of CORS do not authenticate clients. Non-browser clients on the reachable network can access the API through Nginx. Revisit authentication, authorization, HTTPS, host restrictions and protection against cross-site requests before wider access or administrative actions. An external TLS-terminating proxy will need a deliberate trusted forwarded-header configuration.

## Configuration

Monitor settings are in its `appsettings.json` and use its existing unprefixed environment variables. API settings are in the `Config` section of its `appsettings.json` (with Development-specific paths when running directly). Compose passes these optional overrides to the API from the environment or Compose's .env file:

| Variable | Production default |
| --- | --- |
| `Config__DisconnectionsFile` | `data/connectionFailures.csv` |
| `Config__LastSuccessfulConnectionFile` | `data/lastSuccessfulConnection.txt` |
| `Config__CurrentStatusFile` | `data/currentStatus.txt` |
| `Config__MonitorHeartbeatTimeoutSeconds` | `20` |
| `Config__SpeedTestsFile` | `data/speedTests-real.csv` |
| `Config__SpeedTestsEnabled` | `false` |
| `Config__SpeedTestsAllowedOrigin` | unset; required to enable manual tests |
| `Config__SpeedTestServerId` | `49` (London, Clouvider at time of implementation) |
| `Config__SpeedTestTimeoutSeconds` | `90` |
| `Config__SpeedTestCooldownSeconds` | `300` |

The Compose API port is fixed at 5000 to match Nginx and the debugging override. If you override paths, keep the monitor's filenames and the shared mount in sync.

## Manual broadband speed tests

The API image includes a pinned, checksum-verified [LibreSpeed CLI release](https://github.com/librespeed/speedtest-cli/releases/tag/v1.0.15). The dashboard can trigger a test from the machine running the API, not the browser.

Tests are **disabled by default**. To enable them for local Compose, set the exact origin used to access the UI (scheme, host and port):

```bash
Config__SpeedTestsEnabled=true \
Config__SpeedTestsAllowedOrigin=http://localhost \
Config__SpeedTestServerId=49 \
docker compose up -d --build
```

For a separate GHCR deployment Compose file, add the same settings under the API's environment and use the actual LAN dashboard origin (for example `http://192.168.1.10:8080`). Do not expose the API or dashboard to the internet. The allowed origin plus custom request header prevents common cross-site request and DNS-rebinding attacks, but is not authentication. Everyone who can access the configured dashboard on the trusted LAN can run a test; disable the feature or add real authentication before widening access.

A run uses 15 seconds for each transfer direction; actual duration and data use vary. At about 93 Mbps download and 91 Mbps upload, the trial transferred around 359 MB. Manual runs have a five-minute cooldown, including failed attempts, and run independently of the browser connection. No scheduled runs are enabled.

Real results (including failed attempts with empty metrics) are stored in the persistent data mount in `speedTests-real.csv` with headers and UTC times. This is deliberately separate from the previous fake prototype's CSV. Do not mix sample data with real results. The CLI fixture under `.github/fixtures/` is **only** for CI and never runs in the production image.

## Dependency and build checks

From each .NET project directory:

```bash
dotnet restore
dotnet list package --vulnerable --include-transitive
dotnet build
```

From `DataConnectionMonitorUI`:

```bash
npm ci
npm audit
npm run build
```

The GitHub Actions UI smoke test builds the containers and exercises the API through Nginx, live SignalR events, heartbeat expiry and recovery, origin restrictions and the optional development configuration. See [todo.md](todo.md) for the remaining deployment checks and planned features.
