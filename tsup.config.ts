import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "node20",
  // better-sqlite3 ships native bindings; keep it external.
  external: ["better-sqlite3"],
  // Emit dist/index.js (not .cjs) so `node dist/index.js` works as specified.
  outExtension: () => ({ js: ".js" }),
});
