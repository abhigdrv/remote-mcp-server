import { serve } from "@hono/node-server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { config } from "./config.js";
import { closeDb } from "./lib/db.js";
import { apiKeyAuth } from "./middleware/auth.js";
import { createMcpServer, SERVER_NAME, TOOL_NAMES } from "./server.js";
import { readVersion } from "./version.js";

const version = readVersion();

const app = new Hono();

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "x-api-key", "mcp-session-id"],
    exposeHeaders: ["mcp-session-id"],
  }),
);

app.get("/", (c) =>
  c.json({
    name: SERVER_NAME,
    version,
    description: "Remote MCP server (HTTP Streamable transport)",
    endpoints: { mcp: "POST /mcp", health: "GET /health" },
    tools: TOOL_NAMES,
  }),
);

app.get("/health", (c) =>
  c.json({ status: "ok", timestamp: new Date().toISOString(), version }),
);

// Auth applies to the MCP endpoint only.
app.use("/mcp", apiKeyAuth);

app.post("/mcp", async (c) => {
  // Stateless: a fresh server + transport per request, closed when done.
  const server = createMcpServer(version);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    // Stateless request/response: return a JSON body instead of an SSE stream.
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(c.req.raw);
  } catch (error) {
    console.error("[mcp] request handling failed", error);
    const message =
      !config.isProduction && error instanceof Error
        ? error.message
        : "Internal server error";
    return c.json(
      {
        jsonrpc: "2.0",
        error: { code: -32603, message },
        id: null,
      },
      500,
    );
  } finally {
    void server.close();
  }
});

app.onError((err, c) => {
  console.error("[http] unhandled error", err);
  const message =
    !config.isProduction && err instanceof Error
      ? err.message
      : "Internal server error";
  return c.json({ error: "Internal server error", message }, 500);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`▶ ${SERVER_NAME} v${version} listening on http://localhost:${info.port}`);
  console.log(`  auth: ${config.authEnabled ? "enabled" : "DISABLED (dev mode — set API_KEY)"}`);
  console.log(`  tools registered: ${TOOL_NAMES.length}`);
  if (!config.authEnabled) {
    console.warn("  ⚠ API_KEY is not set — the /mcp endpoint is unauthenticated.");
  }
});

function shutdown(signal: string): void {
  console.log(`\n${signal} received, shutting down…`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
  // Failsafe if close hangs.
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
