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

- `GetCurrentConnectionStatus`: Returns the saved `Connected`, `Retrying` or `Disconnected` state, or `null` if there is no valid recorded status. Call on connection and reconnection before relying on live updates.

#### Events

- `LastSuccessfulConnection`: This event is raised when the last successful connection changes.

- `CurrentConnectionStatus`: This event is raised when the current connection status changes.