import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Reads the package version from package.json. Walks up from this module's
 * directory so it works under both tsx (src) and the built dist output.
 */
export function readVersion(): string {
  let dir =
    typeof __dirname !== "undefined"
      ? __dirname
      : dirname(fileURLToPath(import.meta.url));

  for (let i = 0; i < 5; i++) {
    try {
      const raw = readFileSync(join(dir, "package.json"), "utf8");
      const parsed = JSON.parse(raw) as { version?: string };
      if (parsed.version) {
        return parsed.version;
      }
    } catch {
      // not here; walk up
    }
    dir = dirname(dir);
  }
  return "0.0.0";
}
