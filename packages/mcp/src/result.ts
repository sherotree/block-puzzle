import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/** JSON object returned by every tool handler (always an object, never an array). */
export type ToolData = { [key: string]: unknown };

export type ToolResponse = {
  isError: boolean;
  data: ToolData;
};

export function ok(data: ToolData): ToolResponse {
  return { isError: false, data: { ok: true, ...data } };
}

export function err(message: string, extra: ToolData = {}): ToolResponse {
  return { isError: true, data: { ok: false, error: message, ...extra } };
}

/** MCP tool result: JSON text plus structuredContent for clients that support it. */
export function toCallToolResult(response: ToolResponse): CallToolResult {
  return {
    isError: response.isError,
    content: [{ type: "text", text: JSON.stringify(response.data, null, 2) }],
    structuredContent: response.data,
  };
}
