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

- [ ] Add nginx to docker compose.
- [ ] Change page title
- [ ] Add last successful connection endpoint to UI.
- [ ] Add connection status indicator traffic light
- [ ] Update readme doc

### Instead of Authentication

- [ ] Remove published API ports from production Compose configuration.
- [ ] Create development Compose override for API debugging.
- [ ] Configure Nginx as the single entry point.
- [ ] Remove unnecessary CORS configuration.
- [ ] Restrict WebSocket origins.
- [ ] Document network exposure assumptions.- [ ] Remove published API ports from production Compose configuration.
- [ ] Create development Compose override for API debugging.
- [ ] Configure Nginx as the single entry point.
- [ ] Remove unnecessary CORS configuration.
- [ ] Restrict WebSocket origins.
- [ ] Document network exposure assumptions.