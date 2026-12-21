# TODO List

## DataConnectionMonitor

- [x] Output folder location to environment variable / config file.
- [x] Other consts to config file.
- [x] DNS list to config file.
- [x] Add dockerfile with multi-stage build and proper build process.
- [x] Write connection status to file

## DataConnectionMonitorAPI

- [x] Add dockerfile with multi-stage build and proper build process.
- [x] Add endpoint for lastSuccessfulConnection endpoint.
- [x] Implement file monitoring for connection status.
- [x] Implement file monitoring for last successful connection.
- [x] Read connection status from file, implement web socket to push status to UI.
- [x] Read last successful connection from file, implement web socket to push status to UI.
- [x] Add readme for API.
- [x] Add namespaces for custom classes.
- [x] Add logging to file and associated classes.
- [x] Add single reference to config file.

## DataConnectionMonitorUI

- [x] Replace Vite Preview with Nginx in the UI image. Build with Node and `npm ci`, then serve only `dist` from the final image.
- [x] Change page title
- [x] Add last successful connection endpoint to UI.
- [x] Add connection status indicator traffic light
- [x] Detect a stalled monitor via the current status file heartbeat; distinguish monitor and API unavailability.
- [x] Update readme doc

## Deployment and network access

- [ ] Check the Debian server's running images, published ports and last successful ping. Back up the output directory before changing the deployment.
- [x] Serve the React app with a fallback to `index.html` for client routes.
- [x] Make Nginx the only published service.
- [x] Proxy `/api/` and `/disconnections-hub` to `api:5000`. Preserve the paths and support SignalR negotiation and WebSocket upgrades.
- [x] Remove the published API port from production Compose. Keep direct debugging access in a development override (`127.0.0.1:5050:5000`).
- [x] Remove the wildcard CORS policy and its references once the UI and API share an origin. Restrict WebSocket origins separately.
- [ ] Verify a dashboard refresh, outage history and live status updates on the Debian deployment through Nginx. Check that the API has no direct production port.
- [x] Document the trusted LAN assumption.
- [ ] Revisit authentication before allowing wider access or adding administrative controls.
- [x] Add a root README covering dev container startup, port forwarding, Compose commands and dependency checks. Run Compose inside the dev container during development. The host Docker daemon manages a separate set of containers.
- [x] Align API environment variables with the `Config` section (e.g. `Config__DisconnectionsFile`) and test an override.

## Feature: Broadband speed tests

Compare speeds from the wired Debian server at different times of day using consistent, independent test endpoints.

### Existing prototype

[feature/api-speed-tests](https://github.com/Dark-Hippo/data-connection-monitor/tree/feature/api-speed-tests) contains the result model, runner interface, fake runner, CSV store and three API routes. The readings are hardcoded. Keep sample data separate from real measurements.

- [ ] Bring the prototype up to date with `master` and retain the current deployment settings.
- [ ] Test `POST /api/speedtests/run`, `GET /api/speedtests/latest` and `GET /api/speedtests` with fake data. Cover empty history and persistence across restarts.
- [ ] Configure `Config__SpeedTestsFile` on the persistent data mount and set a development path.

### First release: Manual tests

- [ ] Trial LibreSpeed CLI on the Debian server. Check available servers, bandwidth use and JSON output before choosing the runner.
- [ ] Implement `ISpeedTestRunner` with a real provider. Keep the fake runner for development and automated tests only.
- [ ] Record UTC start and finish times, speeds in Mbps, latency, jitter, packet loss, ISP, test engine and server identity. Store unavailable metrics as null.
- [ ] Restrict who can start a test and protect the POST route against cross-site requests. Add a cooldown and allow only one active test across all triggers.
- [ ] Enforce a timeout, stop the child process on cancellation and record failures separately from valid readings.
- [ ] Add a manual test button, running state, latest result and error feedback to the dashboard.
- [ ] Test parsing, failed runs, concurrent requests and CSV round trips. Verify a real test through Nginx and confirm the monitor keeps logging.

### Scheduled tests and reporting

- [ ] Add an opt-in schedule with configurable times and time zone. Skip runs while offline or busy and estimate monthly data use before enabling it.
- [ ] Use a consistent primary server and allow occasional comparison tests against a second server. Keep results distinguishable by server.
- [ ] Flag outages overlapping a speed test without discarding them. Compare idle latency with latency under load where available.
- [ ] Add date filters, speed and latency graphs, median speeds, peak versus off-peak comparisons and CSV export.
- [ ] Show configurable advertised and guaranteed minimum speeds. Calculate the percentage of successful tests below the minimum and report failed tests separately.
