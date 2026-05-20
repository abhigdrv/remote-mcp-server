import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fail, okJson } from "../lib/tool-result.js";

export function registerSystemTools(server: McpServer): void {
  server.tool(
    "get-server-time",
    "Returns the current server time in UTC (ISO 8601) and the resolved timezone.",
    {},
    async () => {
      try {
        const now = new Date();
        return okJson({
          utc: now.toISOString(),
          epochMs: now.getTime(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      } catch (error) {
        return fail("get-server-time", error);
      }
    },
  );

  server.tool(
    "get-system-info",
    "Returns Node.js version, platform/architecture, memory usage, and process uptime.",
    {},
    async () => {
      try {
        const mem = process.memoryUsage();
        return okJson({
          nodeVersion: process.version,
          platform: process.platform,
          arch: process.arch,
          uptimeSeconds: Math.round(process.uptime()),
          memory: {
            rssMb: +(mem.rss / 1024 / 1024).toFixed(2),
            heapUsedMb: +(mem.heapUsed / 1024 / 1024).toFixed(2),
            heapTotalMb: +(mem.heapTotal / 1024 / 1024).toFixed(2),
          },
        });
      } catch (error) {
        return fail("get-system-info", error);
      }
    },
  );

  server.tool(
    "echo",
    "Echoes the provided message back along with a server timestamp.",
    { message: z.string().describe("The message to echo back") },
    async ({ message }) => {
      try {
        return okJson({ message, timestamp: new Date().toISOString() });
      } catch (error) {
        return fail("echo", error);
      }
    },
  );
}
