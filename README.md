# Remote MCP Server

A production-ready remote [MCP](https://modelcontextprotocol.io) server built on
[Hono](https://hono.dev) + TypeScript, exposing tools over the **HTTP Streamable**
transport. Deployable to any Node.js 20+ host and connectable from MCP clients.

- **Stateless** request/response (`enableJsonResponse`) — no session store.
- **API-key auth** on `/mcp` (Bearer or `x-api-key`).
- **10 tools** across system, files, HTTP, and a demo SQLite database.
- Security hardening: path-traversal prevention, SELECT-only SQL, private-IP
  blocking, response size caps, production error masking.

---

## Setup

```bash
npm install
cp .env.example .env        # then edit .env
npm run dev                  # tsx watch, hot reload
```

The server logs its port, auth status, and registered tool count on startup:

```
▶ remote-mcp-server v1.0.0 listening on http://localhost:3000
  auth: enabled
  tools registered: 10
```

### Environment variables

| Var                | Default          | Description                                              |
| ------------------ | ---------------- | -------------------------------------------------------- |
| `PORT`             | `3000`           | HTTP port.                                               |
| `API_KEY`          | _(unset)_        | If set, required on `/mcp`. **If unset, auth is skipped** (dev mode) with a console warning. |
| `NODE_ENV`         | `development`    | `development` \| `production` \| `test`. Production masks error detail. |
| `ALLOWED_FILE_DIR` | `./data/files`   | Sandbox directory for the file tools (created on demand).|

### Scripts

| Script              | Action                                  |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Dev server with hot reload (tsx watch). |
| `npm run build`     | Bundle to `dist/index.js` (tsup, CJS).  |
| `npm start`         | Run the built server.                   |
| `npm run typecheck` | `tsc --noEmit` (strict).                |
| `npm test`          | Run the Vitest suite.                   |

---

## Endpoints

| Method | Path      | Auth | Description                                           |
| ------ | --------- | ---- | ----------------------------------------------------- |
| `POST` | `/mcp`    | ✅   | MCP HTTP Streamable endpoint (JSON-RPC 2.0).          |
| `GET`  | `/health` | ❌   | `{ status: "ok", timestamp, version }`.               |
| `GET`  | `/`       | ❌   | Basic info: name, version, endpoints, tool list.      |

### Transport note

This server uses the MCP SDK's `WebStandardStreamableHTTPServerTransport`, which
speaks native Web `Request`/`Response` and integrates directly with Hono via
`c.req.raw`. It runs in **stateless** mode (`sessionIdGenerator: undefined`,
`enableJsonResponse: true`): each request builds a fresh `McpServer`, handles the
call, and closes. No session header or SSE GET stream is required.

---

## Tools

### System

| Tool              | Input                | Output                                                    |
| ----------------- | -------------------- | --------------------------------------------------------- |
| `get-server-time` | _none_               | `{ utc, epochMs, timezone }`                              |
| `get-system-info` | _none_               | Node version, platform/arch, memory (MB), uptime (s)      |
| `echo`            | `{ message: string }`| `{ message, timestamp }`                                  |

### Files (sandboxed to `ALLOWED_FILE_DIR`)

| Tool         | Input                                   | Notes                                            |
| ------------ | --------------------------------------- | ------------------------------------------------ |
| `read-file`  | `{ path: string }`                      | Reduced to `basename`; reads UTF-8 text.         |
| `write-file` | `{ filename: string, content: string }` | Reduced to `basename`; returns `bytesWritten`.   |
| `list-files` | _none_                                  | `[{ name, sizeBytes, modified }]`.               |

### HTTP

| Tool         | Input                                                        | Notes                                                          |
| ------------ | ------------------------------------------------------------ | -------------------------------------------------------------- |
| `fetch-url`  | `{ url, method?, headers?, body? }`                          | 10s timeout; body truncated to 10,000 chars; private IPs blocked. |
| `fetch-json` | `{ url: string }`                                            | GET → parsed JSON; private IPs blocked.                        |

### Database (in-memory demo, seeded with `users` + `products`)

| Tool             | Input                              | Notes                                                  |
| ---------------- | ---------------------------------- | ------------------------------------------------------ |
| `db-query`       | `{ sql: string, params?: array }`  | **SELECT/WITH only**; parameterized; no stacked statements. |
| `db-list-tables` | _none_                             | Tables + `CREATE` schema.                              |

---

## Connecting from Claude Desktop

Claude Desktop connects to stdio servers natively. For a **remote HTTP** server,
bridge it with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) in
`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "remote-mcp-server": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://your-host.example.com/mcp",
        "--header",
        "Authorization: Bearer your-secret-api-key-here"
      ]
    }
  }
}
```

For clients with native HTTP Streamable support, point them at
`https://your-host.example.com/mcp` and send the API key via the `Authorization:
Bearer <key>` or `x-api-key: <key>` header.

---

## Testing with curl

```bash
# Health check (no auth)
curl http://localhost:3000/health

# Initialize (JSON-RPC); send your key via Authorization or x-api-key
curl -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer your-secret-api-key-here" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'

# List tools
curl -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer your-secret-api-key-here" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'

# Call a tool
curl -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer your-secret-api-key-here" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"db-query","arguments":{"sql":"SELECT * FROM users"}}}'
```

A missing or invalid key returns `401`:

```json
{ "error": "Unauthorized", "message": "Missing or invalid API key" }
```

---

## Deployment

Build first:

```bash
npm ci
npm run build
```

### pm2

```bash
npm install -g pm2
API_KEY=... NODE_ENV=production PORT=3000 pm2 start dist/index.js --name mcp-server
pm2 save
pm2 startup        # follow the printed command to persist across reboots
```

### systemd

`/etc/systemd/system/mcp-server.service`:

```ini
[Unit]
Description=Remote MCP Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/mcp-server
ExecStart=/usr/bin/node /opt/mcp-server/dist/index.js
Restart=on-failure
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=API_KEY=your-secret-api-key-here
Environment=ALLOWED_FILE_DIR=/opt/mcp-server/data/files

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now mcp-server
sudo journalctl -u mcp-server -f
```

The server handles `SIGTERM`/`SIGINT` for graceful shutdown (closes the HTTP
listener and the database), so both pm2 and systemd restarts are clean.

Put a TLS-terminating reverse proxy (nginx, Caddy) in front for HTTPS.

---

## Security

| Control                          | Implementation                                                        |
| -------------------------------- | --------------------------------------------------------------------- |
| API-key auth on `/mcp`           | Bearer / `x-api-key`, constant-time compare; dev-mode bypass warns.   |
| Path-traversal prevention        | `path.basename()` + resolved-prefix re-check inside `ALLOWED_FILE_DIR`.|
| SQL injection                    | Parameterized queries; single SELECT/WITH only; mutations/stacking rejected. |
| Private-IP blocking (`fetch-*`)  | Rejects `localhost`, `127.*`, `10.*`, `192.168.*`, `172.16–31.*`, `::1`, `0.0.0.0`, link-local, and non-http(s) schemes. |
| Response size limits             | Fetch tools truncate the body to 10,000 chars.                        |
| No stack traces in production    | When `NODE_ENV=production`, errors return a generic message.          |

> **Residual SSRF risk:** the private-IP block is a host-string check; it does
> **not** resolve DNS or normalize every IP encoding, so SSRF via DNS rebinding
> remains possible. For untrusted networks, resolve the host and validate the
> resolved IP, or run behind an egress allow-list.

---

## License

MIT
