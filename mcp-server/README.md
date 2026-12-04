# GrowwLens MCP server

This is the standalone Node.js Streamable HTTP MCP service. The Next.js app
stays on Vercel and connects to this service using the MCP client. The service
requires Node.js 22 or newer.

## Railway deployment

The service is in a monorepo. Deploy it as a separate Railway service from the
GrowwLens GitHub repository:

1. Make sure the repository branch Railway will deploy contains the `mcp-server`
   directory and its `package-lock.json`.
2. Create a Railway service from that GitHub repository.
3. Set the service's **Root Directory** to `mcp-server`.
4. Use these commands from that directory:
   - Build: `npm run build`
   - Start: `npm start`
5. Add the environment variables listed below in the Railway service's
   **Variables** settings, then deploy.
6. Set the service health-check path to `/health`. The check returns `{"status":"ok"}`
   only when `MCP_DATABASE_URL` can connect to PostgreSQL.
7. After deployment, configure Vercel with the public service URL ending in
   `/mcp` and the same `MCP_SERVER_TOKEN`.

No `railway.json` file is required when the root directory and commands are
configured in Railway. `package.json` and `package-lock.json` provide the Node
runtime and npm scripts. Railway supplies `PORT` at runtime; do not set it to
the local example value in Railway. The service binds to `0.0.0.0` and uses
`process.env.PORT`; the `8787` fallback in `.env.example` is for local use.

## Railway environment variables

| Variable | Required for | Notes |
| --- | --- | --- |
| `MCP_DATABASE_URL` | Health check and action status/idempotency | PostgreSQL connection URL with TLS, such as the same database used by Vercel. |
| `MCP_SERVER_TOKEN` | MCP requests | Shared only between this Railway service and Vercel; use a random value of at least 32 characters. |
| `NOTION_API_KEY` | Notion append tool | Keep the integration secret in Railway variables. |
| `NOTION_PAGE_ID` | Notion append tool | ID of the shared `GrowwLens — Weekly Product Pulse Log` page. |
| `GOOGLE_CLIENT_ID` | Gmail send tool | OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | Gmail send tool | OAuth client secret. |
| `GOOGLE_REFRESH_TOKEN` | Gmail send tool | OAuth refresh token granted `gmail.send` and `gmail.readonly`. |
| `PORT` | HTTP listener | Supplied by Railway. Do not add a fixed value. |

`MCP_DATABASE_URL` and `MCP_SERVER_TOKEN` are needed for a working deployed MCP
endpoint. Notion and Gmail actions also need their corresponding credentials.
Gmail sends use the configured account and are subject to Gmail/API quotas.
The app and service can use the same PostgreSQL database URL; their data is
stored in separate tables. Do not add any of these values to source files,
commit a real `.env` file, or expose them with a `NEXT_PUBLIC_` prefix.

## Local checks

From the repository root:

```bash
npm test --prefix mcp-server
npm run build --prefix mcp-server
```

For local development, create an ignored `mcp-server/.env` from
`.env.example`, fill in only the values needed for your test, and run:

```bash
npm run dev --prefix mcp-server
```
