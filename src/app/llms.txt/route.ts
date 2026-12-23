import { getCatalog, href, storefronts } from "@/lib/catalog";
import { getShop } from "@/lib/shop";
import { absolute, EMAIL, PHONE_LABEL, SITE_NAME } from "@/lib/site";

export const revalidate = 300;

/** llmstxt.org summary, in English, linking the Markdown version of the key pages. */
export async function GET() {
  const c = getCatalog("en");
  const shop = await getShop("en");
  const link = (title: string, path: string, note?: string | null) =>
    `- [${title}](${absolute(`${href("en", path)}.md`)})${note ? `: ${note.replace(/\s+/g, " ").trim()}` : ""}`;
  const story = c.home.sections.find((x) => x.type === "image-with-text-block")?.texts[1];
  const body = `# ${SITE_NAME}

> ${c.home.seoDescription ?? "Handwoven Berber rugs and Moroccan home decor."}

${story ?? ""}

- Contact: ${EMAIL}, ${PHONE_LABEL}
- Every page has a Markdown version: add \`.md\` to its address (homepage: \`/index.md\`), or request it with \`Accept: text/markdown\`.
- Read-only MCP server (Streamable HTTP, no sign-in) to search the catalog and read pages: ${absolute("/mcp")}
- All pages: ${absolute("/sitemap.xml")}

## Shop

${shop.collections
  .filter((x) => x.productHandles.length)
  .map((x) => link(x.title || "All pieces", `/collections/${x.handle}`, `${x.productHandles.length} pieces`))
  .join("\n")}

## About and help

${c.pages.map((p) => link(p.title, `/pages/${p.handle}`, p.seoDescription)).join("\n")}

## Journal

${c.articles.map((a) => link(a.title, `/blogs/${a.blogHandle}/${a.handle}`, a.seoDescription)).join("\n")}

## Policies

${c.policies.map((p) => link(p.title, `/policies/${p.handle}`)).join("\n")}

## Optional

Regional storefronts, each with its own language and currency:

${storefronts()
  .map((s) => `- [${s.label}](${absolute(s.id === "fr" ? "/index.md" : `/${s.id}.md`)}): prices in ${s.currency}`)
  .join("\n")}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
