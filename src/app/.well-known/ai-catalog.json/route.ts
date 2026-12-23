import { absolute } from "@/lib/site";

export const dynamic = "force-static";

/** Tells MCP clients where the server card is. */
export function GET() {
  const catalog = {
    specVersion: "1.0",
    entries: [{ identifier: "urn:air:taraknasisters.org:mcp:catalog", type: "application/mcp-server-card+json", url: absolute("/mcp/server-card") }],
  };
  return new Response(JSON.stringify(catalog, null, 2), {
    headers: { "Content-Type": "application/ai-catalog+json", "Access-Control-Allow-Origin": "*" },
  });
}
