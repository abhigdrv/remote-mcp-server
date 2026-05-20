import type { Context, Next } from "hono";
import { config } from "../config.js";
import { safeEqual } from "../lib/security.js";

/**
 * Guards a route with API-key auth. Accepts either `Authorization: Bearer
 * <token>` or `x-api-key: <token>`, compared against config.apiKey in constant
 * time. When no API_KEY is configured the middleware is a no-op (dev mode).
 */
export async function apiKeyAuth(c: Context, next: Next): Promise<Response | void> {
  if (!config.authEnabled || config.apiKey === undefined) {
    return next();
  }

  const presented = extractToken(c);
  if (presented === null || !safeEqual(presented, config.apiKey)) {
    return c.json(
      { error: "Unauthorized", message: "Missing or invalid API key" },
      401,
    );
  }

  return next();
}

function extractToken(c: Context): string | null {
  const authHeader = c.req.header("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length).trim();
  }
  const apiKeyHeader = c.req.header("x-api-key");
  if (apiKeyHeader) {
    return apiKeyHeader.trim();
  }
  return null;
}
