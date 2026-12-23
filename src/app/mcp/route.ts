import { callTool, CAPABILITIES, INSTRUCTIONS, listTools, PROTOCOL_VERSIONS, SERVER_INFO } from "@/lib/mcp";

/**
 * MCP over Streamable HTTP, stateless: each POST carries one JSON-RPC message and gets one JSON answer.
 * Public and read-only, so there is no sign-in and any origin may call it.
 */
export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });
const error = (id: unknown, code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > MAX_BODY) return error(null, -32600, "Request too large", 413);
  let msg: unknown;
  try {
    msg = JSON.parse(text);
  } catch {
    return error(null, -32700, "Parse error", 400);
  }
  if (!isObject(msg) || msg.jsonrpc !== "2.0") return error(null, -32600, "Invalid request", 400);
  // Notifications and responses need no answer.
  if (msg.id === undefined || typeof msg.method !== "string") return new Response(null, { status: 202, headers: CORS });

  const { id, method } = msg;
  const params = isObject(msg.params) ? msg.params : {};
  const version = req.headers.get("mcp-protocol-version");
  if (method !== "initialize" && version && !PROTOCOL_VERSIONS.includes(version)) return error(id, -32600, `Unsupported protocol version. Supported: ${PROTOCOL_VERSIONS.join(", ")}`, 400);

  const result = (r: unknown) => json({ jsonrpc: "2.0", id, result: r });
  try {
    switch (method) {
      case "initialize": {
        const asked = params.protocolVersion;
        return result({
          protocolVersion: typeof asked === "string" && PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
          capabilities: CAPABILITIES,
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        });
      }
      case "ping":
        return result({});
      case "tools/list":
        return result({ tools: listTools() });
      case "tools/call": {
        const r = await callTool(params.name, isObject(params.arguments) ? params.arguments : {});
        return r ? result(r) : error(id, -32602, "Unknown tool");
      }
      default:
        return error(id, -32601, "Method not found");
    }
  } catch (e) {
    console.error("[mcp]", e);
    return error(id, -32603, "Internal error");
  }
}

/** No server-initiated stream. */
export function GET() {
  return new Response("This is an MCP endpoint: send JSON-RPC messages with POST.\n", { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS" } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
