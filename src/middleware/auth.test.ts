import { Hono } from "hono";
import { beforeAll, describe, expect, it, vi } from "vitest";

// config.ts reads process.env at import time, so set it before importing.
beforeAll(() => {
  vi.stubEnv("API_KEY", "topsecret");
  vi.stubEnv("NODE_ENV", "test");
});

async function buildApp(): Promise<Hono> {
  const { apiKeyAuth } = await import("./auth.js");
  const app = new Hono();
  app.use("/mcp", apiKeyAuth);
  app.post("/mcp", (c) => c.json({ ok: true }));
  return app;
}

describe("apiKeyAuth", () => {
  it("rejects requests with no credentials", async () => {
    const app = await buildApp();
    const res = await app.request("/mcp", { method: "POST" });
    expect(res.status).toBe(401);
  });

  it("rejects an invalid key", async () => {
    const app = await buildApp();
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { "x-api-key": "wrong" },
    });
    expect(res.status).toBe(401);
  });

  it("accepts a valid Bearer token", async () => {
    const app = await buildApp();
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { authorization: "Bearer topsecret" },
    });
    expect(res.status).toBe(200);
  });

  it("accepts a valid x-api-key header", async () => {
    const app = await buildApp();
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { "x-api-key": "topsecret" },
    });
    expect(res.status).toBe(200);
  });
});
