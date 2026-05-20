import { promises as fs } from "node:fs";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { config } from "../config.js";
import { sanitizeFilename } from "../lib/security.js";
import { fail, ok, okJson } from "../lib/tool-result.js";

const baseDir = path.resolve(config.allowedFileDir);

/** Resolve a sanitized name under baseDir and verify it stays inside it. */
function resolveSafe(name: string): string {
  const safeName = sanitizeFilename(name);
  const resolved = path.resolve(baseDir, safeName);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error("Path escapes the allowed directory");
  }
  return resolved;
}

export function registerFileTools(server: McpServer): void {
  server.tool(
    "read-file",
    `Reads a text file from the allowed directory (${config.allowedFileDir}). The path is reduced to its basename.`,
    { path: z.string().describe("File name to read (basename only)") },
    async ({ path: filePath }) => {
      try {
        const target = resolveSafe(filePath);
        const content = await fs.readFile(target, "utf8");
        return ok(content);
      } catch (error) {
        return fail("read-file", error);
      }
    },
  );

  server.tool(
    "write-file",
    `Writes a text file to the allowed directory (${config.allowedFileDir}). The filename is reduced to its basename.`,
    {
      filename: z.string().describe("File name to write (basename only)"),
      content: z.string().describe("Text content to write"),
    },
    async ({ filename, content }) => {
      try {
        const target = resolveSafe(filename);
        await fs.mkdir(baseDir, { recursive: true });
        await fs.writeFile(target, content, "utf8");
        return okJson({
          filename: path.basename(target),
          bytesWritten: Buffer.byteLength(content, "utf8"),
        });
      } catch (error) {
        return fail("write-file", error);
      }
    },
  );

  server.tool(
    "list-files",
    `Lists files in the allowed directory (${config.allowedFileDir}) with size and modified date.`,
    {},
    async () => {
      try {
        await fs.mkdir(baseDir, { recursive: true });
        const entries = await fs.readdir(baseDir, { withFileTypes: true });
        const files = await Promise.all(
          entries
            .filter((e) => e.isFile())
            .map(async (e) => {
              const stat = await fs.stat(path.join(baseDir, e.name));
              return {
                name: e.name,
                sizeBytes: stat.size,
                modified: stat.mtime.toISOString(),
              };
            }),
        );
        return okJson(files);
      } catch (error) {
        return fail("list-files", error);
      }
    },
  );
}
