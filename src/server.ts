import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerDbTools } from "./tools/db.js";
import { registerFileTools } from "./tools/files.js";
import { registerHttpTools } from "./tools/http.js";
import { registerSystemTools } from "./tools/system.js";

export const SERVER_NAME = "remote-mcp-server";

/** Names of every tool registered, for logging and the info endpoint. */
export const TOOL_NAMES: ReadonlyArray<string> = [
  "get-server-time",
  "get-system-info",
  "echo",
  "read-file",
  "write-file",
  "list-files",
  "fetch-url",
  "fetch-json",
  "db-query",
  "db-list-tables",
];

/**
 * Builds a fresh McpServer with all tools registered. The HTTP layer is
 * stateless, so a new instance is created per request and closed afterwards.
 */
export function createMcpServer(version: string): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version });
  registerSystemTools(server);
  registerFileTools(server);
  registerHttpTools(server);
  registerDbTools(server);
  return server;
}
