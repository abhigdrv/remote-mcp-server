import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDb } from "../lib/db.js";
import { isReadOnlySql } from "../lib/security.js";
import { fail, okJson } from "../lib/tool-result.js";

type SqlParam = string | number | boolean | null;

export function registerDbTools(server: McpServer): void {
  server.tool(
    "db-query",
    "Runs a read-only (SELECT / WITH) query against the demo SQLite database. Mutations and stacked statements are rejected. Use ? placeholders with `params`.",
    {
      sql: z.string().describe("A single SELECT or WITH...SELECT statement"),
      params: z
        .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
        .optional()
        .describe("Positional parameters for ? placeholders"),
    },
    async ({ sql, params }) => {
      try {
        if (!isReadOnlySql(sql)) {
          throw new Error("Only single read-only SELECT/WITH queries are allowed");
        }
        const stmt = getDb().prepare(sql);
        const rows = stmt.all(...((params ?? []) as SqlParam[]));
        return okJson({ rowCount: rows.length, rows });
      } catch (error) {
        return fail("db-query", error);
      }
    },
  );

  server.tool(
    "db-list-tables",
    "Lists all tables in the demo database with their CREATE schema.",
    {},
    async () => {
      try {
        const rows = getDb()
          .prepare(
            "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
          )
          .all() as Array<{ name: string; sql: string }>;
        return okJson(rows);
      } catch (error) {
        return fail("db-list-tables", error);
      }
    },
  );
}
