# Remote MCP Server — Design Spec

**Date:** 2026-05-20
**Status:** Approved

## Overview

A production-ready remote MCP (Model Context Protocol) server built on Hono +
TypeScript, exposing tools over HTTP Streamable transport. Deployable to a
remote host and connectable from MCP clients.

## Tech Stack

- Runtime: Node.js 20+ (dev box runs 24)
- HTTP framework: Hono via `@hono/node-server`
- Language: TypeScript, strict mode, no `any`
- MCP SDK: `@modelcontextprotocol/sdk`
- Validation: Zod
- HTTP client: native `fetch`
- DB: `better-sqlite3` (in-memory demo)
- Build: `tsup` · Dev: `tsx` · Test: `vitest`

## Architecture

### Transport bridge (decided)

Hono speaks Web-standard `Request`/`Response`; the SDK's
`StreamableHTTPServerTransport` speaks Node `IncomingMessage`/`ServerResponse`.
On `POST /mcp` we bridge them with `@hono/node-server`'s `toReqRes` /
`toFetchResponse`.

**Stateless per request:** each `POST /mcp` creates a fresh `McpServer` +
`StreamableHTTPServerTransport` (`sessionIdGenerator: undefined`), handles the
request, and closes both. No session map, no SSE GET stream, no session DELETE.
Simplest correct model for stateless tool calls.

### Routes

- `POST /mcp` — MCP endpoint. Auth middleware applied to this route only.
- `GET /health` — `{ status: "ok", timestamp, version }`.
- `GET /` — basic info: name, version, available endpoints.

### Modules

| File | Responsibility |
|------|----------------|
| `src/config.ts` | Zod-validated env → typed `config` object |
| `src/lib/db.ts` | Singleton in-memory SQLite; seed `users`+`products` |
| `src/lib/security.ts` | Pure helpers: `sanitizeFilename`, `isBlockedUrl`, `isReadOnlySql`, `safeEqual` |
| `src/tools/system.ts` | `get-server-time`, `get-system-info`, `echo` |
| `src/tools/files.ts` | `read-file`, `write-file`, `list-files` |
| `src/tools/http.ts` | `fetch-url`, `fetch-json` |
| `src/tools/db.ts` | `db-query`, `db-list-tables` |
| `src/middleware/auth.ts` | Bearer / `x-api-key` check vs `API_KEY` |
| `src/server.ts` | `createMcpServer()` factory; registers all tools |
| `src/index.ts` | Bootstrap: CORS, logger, routes, graceful shutdown, startup log |

Each `tools/*.ts` exports `register(server: McpServer)`. Security-critical logic
lives in `lib/security.ts` as pure functions so it is unit-testable without the
SDK.

## Tools

**System**
1. `get-server-time` → UTC ISO time + resolved timezone.
2. `get-system-info` → node version, platform/arch, memory usage, uptime.
3. `echo` `{ message }` → message + timestamp.

**Files** (all confined to `ALLOWED_FILE_DIR`, created on boot)
4. `read-file` `{ path }` → content; `path.basename()` sanitized.
5. `write-file` `{ filename, content }` → bytes written; sanitized.
6. `list-files` → name, size, mtime for each file.

**HTTP**
7. `fetch-url` `{ url, method?, headers?, body? }` → status, headers, body
   truncated to 10000 chars; 10s `AbortController` timeout; private IPs blocked.
8. `fetch-json` `{ url }` → parsed JSON (GET).

**Database** (in-memory demo)
9. `db-query` `{ sql, params? }` → SELECT-only; parameterized; non-SELECT rejected.
10. `db-list-tables` → tables + schema (`CREATE` SQL).

## Security

- API key auth on `/mcp` (Bearer or `x-api-key`); constant-time compare.
  No `API_KEY` set → auth skipped with a console warning (dev mode).
- Path traversal: `path.basename()` on every file op; resolve under
  `ALLOWED_FILE_DIR` and re-check the prefix.
- SQL: SELECT-only guard (reject `INSERT/UPDATE/DELETE/DROP/...`,
  multi-statement); params passed to prepared statement.
- Private-IP block on `fetch-url`: reject `localhost`, `127.*`, `10.*`,
  `192.168.*`, `172.16–31.*`, `::1`, `0.0.0.0`.
- Response size cap (10000 chars) on fetch tools.
- No stack traces when `NODE_ENV === "production"`.

**Residual risk (documented, not fixed):** the IP block is host-string based and
does not resolve DNS or catch all encodings → SSRF via DNS rebinding remains
possible. Noted in README. Acceptable for this demo scope.

## Error handling

Every tool body in try/catch → `{ content:[{type:"text",text:"Error: <msg>"}],
isError:true }`. Errors `console.error`'d with the tool name. Message detail
suppressed (generic text) in production.

## Config (env)

`PORT` (default 3000), `API_KEY` (optional), `NODE_ENV`
(development|production|test, default development), `ALLOWED_FILE_DIR`
(default `./data/files`). Validated with Zod; invalid env exits non-zero.

## Testing (TDD on security logic)

Vitest. Tests written before/with implementation for `lib/security.ts`:
- `sanitizeFilename` strips traversal (`../`, abs paths).
- `isBlockedUrl` true for each private range, false for public.
- `isReadOnlySql` accepts SELECT/CTE, rejects mutations + multi-statement.
- `safeEqual` correctness.
Plus a small `auth` middleware test.

## Lifecycle

Singleton DB + per-request MCP server (stateless). `SIGTERM`/`SIGINT` →
close HTTP server + DB, exit 0. Startup log: port, auth enabled?, tool count.

## Build / scripts

`dev` (tsx watch), `build` (tsup cjs+dts), `start` (node dist), `typecheck`
(tsc --noEmit), `test` (vitest run).

## Out of scope (YAGNI)

Stateful sessions, SSE streaming, rate limiting, persistent DB, OAuth.
