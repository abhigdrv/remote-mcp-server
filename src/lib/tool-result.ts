import { config } from "../config.js";

export interface TextContent {
  readonly type: "text";
  readonly text: string;
}

export interface ToolResult {
  readonly content: TextContent[];
  readonly isError?: boolean;
  // The SDK's tool callback return type carries an open index signature.
  readonly [key: string]: unknown;
}

/** Wrap text as a successful tool result. */
export function ok(text: string): ToolResult {
  return { content: [{ type: "text", text }] };
}

/** Wrap JSON-serialisable data as a successful tool result. */
export function okJson(data: unknown): ToolResult {
  return ok(JSON.stringify(data, null, 2));
}

/**
 * Log the error with the tool's name for context and return a client-safe
 * error result. Stack traces / raw messages are suppressed in production.
 */
export function fail(toolName: string, error: unknown): ToolResult {
  console.error(`[tool:${toolName}]`, error);
  const message =
    !config.isProduction && error instanceof Error
      ? error.message
      : "An internal error occurred";
  return {
    content: [{ type: "text", text: `Error: ${message}` }],
    isError: true,
  };
}
