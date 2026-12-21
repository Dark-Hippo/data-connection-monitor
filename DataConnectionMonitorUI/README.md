# Internet Connection Monitor UI

React, TypeScript, Bootstrap and Vite frontend for the connection monitoring API.

- `npm ci`: install locked dependencies.
- `npm run dev`: start Vite with hot reload (default port 8080).
- `npm run build`: type-check and build `dist/`.
- `npm run preview`: preview the build locally.

Vite proxies the relative `/api/` and `/disconnections-hub` routes to the API (default `API_HOST=localhost`, `API_PORT=5000`). If the API is running with the optional Compose debugging port, use `API_PORT=5050 npm run dev`.

The production Docker image uses Nginx to serve the compiled assets, proxy API and SignalR traffic and support React Router deep links. It does not run Node or Vite at runtime. The Vite and Nginx proxies preserve the browser's host for the API's same-origin hub checks. Vite's development and preview CORS support is disabled because the frontend uses relative, same-origin routes.

See the [root README](../README.md) for the full development and deployment workflow.
