import { describe, expect, it } from "vitest";
import { isBlockedUrl, isReadOnlySql, safeEqual, sanitizeFilename } from "./security.js";

describe("sanitizeFilename", () => {
  it("keeps a plain filename", () => {
    expect(sanitizeFilename("notes.txt")).toBe("notes.txt");
  });

  it("strips parent-directory traversal", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
  });

  it("strips absolute paths down to the basename", () => {
    expect(sanitizeFilename("/etc/passwd")).toBe("passwd");
  });

  it("strips nested relative paths", () => {
    expect(sanitizeFilename("a/b/c.txt")).toBe("c.txt");
  });

  it("rejects empty / dot-only names", () => {
    expect(() => sanitizeFilename("")).toThrow();
    expect(() => sanitizeFilename("..")).toThrow();
    expect(() => sanitizeFilename(".")).toThrow();
  });
});

describe("isBlockedUrl", () => {
  it("blocks localhost and loopback", () => {
    expect(isBlockedUrl("http://localhost/")).toBe(true);
    expect(isBlockedUrl("http://127.0.0.1:8080/x")).toBe(true);
    expect(isBlockedUrl("http://127.5.5.5/")).toBe(true);
    expect(isBlockedUrl("http://[::1]/")).toBe(true);
    expect(isBlockedUrl("http://0.0.0.0/")).toBe(true);
  });

  it("blocks RFC1918 private ranges", () => {
    expect(isBlockedUrl("http://10.0.0.1/")).toBe(true);
    expect(isBlockedUrl("http://192.168.1.1/")).toBe(true);
    expect(isBlockedUrl("http://172.16.0.1/")).toBe(true);
    expect(isBlockedUrl("http://172.31.255.255/")).toBe(true);
  });

  it("allows public hosts", () => {
    expect(isBlockedUrl("https://example.com/")).toBe(false);
    expect(isBlockedUrl("https://api.github.com/users")).toBe(false);
    expect(isBlockedUrl("http://172.32.0.1/")).toBe(false);
    expect(isBlockedUrl("http://8.8.8.8/")).toBe(false);
  });

  it("blocks non-http(s) schemes", () => {
    expect(isBlockedUrl("file:///etc/passwd")).toBe(true);
    expect(isBlockedUrl("ftp://example.com/")).toBe(true);
  });

  it("blocks malformed URLs", () => {
    expect(isBlockedUrl("not a url")).toBe(true);
  });
});

describe("isReadOnlySql", () => {
  it("accepts SELECT", () => {
    expect(isReadOnlySql("SELECT * FROM users")).toBe(true);
    expect(isReadOnlySql("  select id from products  ")).toBe(true);
  });

  it("accepts CTE (WITH ... SELECT)", () => {
    expect(isReadOnlySql("WITH x AS (SELECT 1) SELECT * FROM x")).toBe(true);
  });

  it("rejects mutations", () => {
    expect(isReadOnlySql("INSERT INTO users VALUES (1)")).toBe(false);
    expect(isReadOnlySql("UPDATE users SET name='x'")).toBe(false);
    expect(isReadOnlySql("DELETE FROM users")).toBe(false);
    expect(isReadOnlySql("DROP TABLE users")).toBe(false);
    expect(isReadOnlySql("PRAGMA table_info(users)")).toBe(false);
  });

  it("rejects stacked statements", () => {
    expect(isReadOnlySql("SELECT 1; DROP TABLE users")).toBe(false);
  });

  it("rejects empty", () => {
    expect(isReadOnlySql("   ")).toBe(false);
  });
});

describe("safeEqual", () => {
  it("returns true for equal strings", () => {
    expect(safeEqual("secret", "secret")).toBe(true);
  });

  it("returns false for different strings", () => {
    expect(safeEqual("secret", "guess")).toBe(false);
    expect(safeEqual("secret", "secre")).toBe(false);
  });
});
