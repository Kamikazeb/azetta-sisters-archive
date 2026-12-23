import { serverCard } from "@/lib/mcp";

export const dynamic = "force-static";

/** The location SEP-2127 reserves; also published under /.well-known/mcp/server-card.json. */
export function GET() {
  return new Response(JSON.stringify(serverCard(), null, 2), {
    headers: { "Content-Type": "application/mcp-server-card+json", "Access-Control-Allow-Origin": "*" },
  });
}
