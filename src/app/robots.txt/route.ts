import { absolute } from "@/lib/site";

export const dynamic = "force-static";

/**
 * Content signals (contentsignals.org): search engines and assistants may use the content to
 * answer people and link here; training models on it is not allowed.
 */
export function GET() {
  const body = `User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Allow: /

Sitemap: ${absolute("/sitemap.xml")}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
