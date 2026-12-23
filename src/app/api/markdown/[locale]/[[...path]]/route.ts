import { href, isLocale } from "@/lib/catalog";
import { pageMarkdown } from "@/lib/markdown";
import { absolute } from "@/lib/site";

/** Reached through src/middleware.ts, never linked directly. */
export async function GET(_req: Request, { params }: { params: Promise<{ locale: string; path?: string[] }> }) {
  const { locale, path = [] } = await params;
  const md = isLocale(locale) ? await pageMarkdown(locale, path) : null;
  const headers: Record<string, string> = { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept" };
  if (md === null) return new Response("# 404\n\nPage not found. See /llms.txt for the pages of this site.\n", { status: 404, headers });
  // Same address as the HTML page: a CDN that ignores Vary must never hand this copy to a browser.
  headers["Cache-Control"] = "private, max-age=300";
  headers.Link = `<${absolute(href(locale, `/${path.join("/")}`))}>; rel="canonical"`;
  return new Response(md, { headers });
}
