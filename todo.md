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

- [x] Build the manual feature on current `master`, retaining the deployment settings and adapting the old prototype.
- [ ] Run the fixture-based CI checks for the manual API routes, empty history and persistence across restarts.
- [x] Configure `Config__SpeedTestsFile` on the persistent data mount and set a development path. Use a separate file from the fake prototype.

### First release: Manual tests

- [x] Trial LibreSpeed CLI on the Debian server (London Clouvider, ID 49). Trial returned 92.98 Mbps down, 91.24 Mbps up and about 359 MB transferred.
- [x] Implement `ISpeedTestRunner` using the pinned LibreSpeed CLI; use a fixture executable only in CI.
- [x] Record UTC start/finish, Mbps, latency, jitter, packet loss (unavailable), ISP (when provided), engine, server ID/name/URL and bytes transferred.
- [x] Opt-in, exact origin allowlist, custom request header, single active run and cooldown. This is a trusted LAN restriction, not authentication.
- [ ] Revisit user-level authorization before wider access.
- [x] Enforce a timeout, stop the child process on timeout/shutdown and mark failed attempts separately from valid readings.
- [x] Add a manual test button, running state, latest result, recent attempts and error feedback to the dashboard.
- [ ] Verify the fixture CI results for parsing, failed runs, concurrent requests and CSV round trips.
- [ ] Verify a real speed test through Nginx on the Debian deployment and confirm the monitor keeps logging.

### Scheduled tests and reporting

- [ ] Add an opt-in schedule with configurable times and time zone. Skip runs while offline or busy and estimate monthly data use before enabling it.
- [ ] Use a consistent primary server and allow occasional comparison tests against a second server. Keep results distinguishable by server.
- [ ] Flag outages overlapping a speed test without discarding them. Compare idle latency with latency under load where available.
- [ ] Add date filters, speed and latency graphs, median speeds, peak versus off-peak comparisons and CSV export.
- [ ] Show configurable advertised and guaranteed minimum speeds. Calculate the percentage of successful tests below the minimum and report failed tests separately.
