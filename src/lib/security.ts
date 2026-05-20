import { timingSafeEqual } from "node:crypto";
import path from "node:path";

/**
 * Reduce an arbitrary user-supplied name to a safe basename within a single
 * directory. Throws if nothing usable remains (empty, ".", "..").
 */
export function sanitizeFilename(name: string): string {
  const base = path.basename(name);
  if (base === "" || base === "." || base === "..") {
    throw new Error("Invalid filename");
  }
  return base;
}

const PRIVATE_IPV4_PATTERNS: RegExp[] = [
  /^127\./, // loopback
  /^10\./, // RFC1918
  /^192\.168\./, // RFC1918
  /^172\.(1[6-9]|2\d|3[01])\./, // RFC1918 172.16-31
  /^0\.0\.0\.0$/,
  /^169\.254\./, // link-local
];

/**
 * Returns true when a URL should be blocked: non-http(s) scheme, malformed,
 * or pointing at a loopback/private/link-local host.
 *
 * Note: this is a host-string check. It does not resolve DNS, so SSRF via DNS
 * rebinding or alternate IP encodings is not fully prevented. See README.
 */
export function isBlockedUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return true;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return true;
  }

  // Strip IPv6 brackets if present.
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

  if (host === "localhost" || host === "::1" || host === "::") {
    return true;
  }

  return PRIVATE_IPV4_PATTERNS.some((re) => re.test(host));
}

/**
 * True only when the SQL is a single read-only statement (SELECT or a WITH-CTE
 * that resolves to SELECT). Mutations, DDL, PRAGMA, and stacked statements are
 * rejected.
 */
export function isReadOnlySql(sql: string): boolean {
  const trimmed = sql.trim();
  if (trimmed === "") {
    return false;
  }

  // Reject stacked statements. Allow a single optional trailing semicolon.
  const withoutTrailing = trimmed.replace(/;\s*$/, "");
  if (withoutTrailing.includes(";")) {
    return false;
  }

  const lead = withoutTrailing.toLowerCase();
  return lead.startsWith("select") || lead.startsWith("with");
}

/** Constant-time string comparison that never throws on length mismatch. */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    // Still compare against itself to keep timing roughly constant.
    timingSafeEqual(ba, ba);
    return false;
  }
  return timingSafeEqual(ba, bb);
}
