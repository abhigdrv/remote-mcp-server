import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { isBlockedUrl } from "../lib/security.js";
import { fail, okJson } from "../lib/tool-result.js";

const TIMEOUT_MS = 10_000;
const MAX_BODY_CHARS = 10_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function headersToObject(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

export function registerHttpTools(server: McpServer): void {
  server.tool(
    "fetch-url",
    "Makes an external HTTP request (10s timeout). Private/loopback hosts are blocked. Response body is truncated to 10000 chars.",
    {
      url: z.string().url().describe("Absolute http(s) URL"),
      method: z
        .enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"])
        .optional()
        .describe("HTTP method (default GET)"),
      headers: z
        .record(z.string())
        .optional()
        .describe("Optional request headers"),
      body: z.string().optional().describe("Optional request body"),
    },
    async ({ url, method, headers, body }) => {
      try {
        if (isBlockedUrl(url)) {
          throw new Error("URL is not allowed (private, loopback, or invalid)");
        }
        const res = await fetchWithTimeout(url, {
          method: method ?? "GET",
          headers,
          body,
        });
        const text = await res.text();
        return okJson({
          status: res.status,
          statusText: res.statusText,
          headers: headersToObject(res.headers),
          body: text.slice(0, MAX_BODY_CHARS),
          truncated: text.length > MAX_BODY_CHARS,
        });
      } catch (error) {
        return fail("fetch-url", error);
      }
    },
  );

  server.tool(
    "fetch-json",
    "Performs a GET request and returns parsed JSON. Private/loopback hosts are blocked.",
    { url: z.string().url().describe("Absolute http(s) URL returning JSON") },
    async ({ url }) => {
      try {
        if (isBlockedUrl(url)) {
          throw new Error("URL is not allowed (private, loopback, or invalid)");
        }
        const res = await fetchWithTimeout(url, {
          method: "GET",
          headers: { accept: "application/json" },
        });
        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`);
        }
        const data: unknown = await res.json();
        return okJson(data);
      } catch (error) {
        return fail("fetch-json", error);
      }
    },
  );
}
