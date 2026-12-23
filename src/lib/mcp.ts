import "server-only";
/** Read-only MCP server for the catalog: tools and identity. Transport: src/app/mcp/route.ts. */
import { getCatalog, href, isLocale, storefronts } from "./catalog";
import { pageMarkdown } from "./markdown";
import { docPath, searchDocs } from "./search";
import { getSearchDocs } from "./search-docs";
import { getShop } from "./shop";
import { absolute, EMAIL, PHONE_LABEL, SITE_NAME, SITE_URL } from "./site";

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
export const SERVER_INFO = {
  name: "org.taraknasisters/catalog",
  title: SITE_NAME,
  version: "1.0.0",
};
export const CAPABILITIES = { tools: {} };
export const DESCRIPTION = "Search Tarakna Sisters' handwoven Moroccan rugs and decor, and read its pages. Read-only.";
export const INSTRUCTIONS =
  "Catalog of Tarakna Sisters, handwoven Berber rugs and Moroccan home decor. Each storefront has its own language and currency; pass the one that fits the shopper. Orders are placed on the website, not through this server.";

/** Discovery document. `remotes` follows SEP-2127; `serverInfo`, `transport` and `capabilities` are the SEP-1649 fields. */
export function serverCard() {
  const url = absolute("/mcp");
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    ...SERVER_INFO,
    description: DESCRIPTION,
    websiteUrl: SITE_URL,
    icons: [{ src: absolute("/icon-192.png"), mimeType: "image/png", sizes: ["192x192"] }],
    remotes: [{ type: "streamable-http", url, supportedProtocolVersions: PROTOCOL_VERSIONS }],
    protocolVersion: PROTOCOL_VERSIONS[0],
    serverInfo: SERVER_INFO,
    transport: { type: "streamable-http", endpoint: url, url },
    capabilities: CAPABILITIES,
    authentication: { required: false },
  };
}

export class InvalidParams extends Error {}

type Args = Record<string, unknown>;
type Tool = { name: string; title: string; description: string; inputSchema: object; run: (args: Args) => Promise<string> };

const storefrontSchema = {
  type: "string",
  enum: storefronts().map((s) => s.id),
  default: "en",
  description: `Regional storefront: ${storefronts().map((s) => `${s.id} (${s.label}, ${s.currency})`).join("; ")}`,
};
function storefrontArg(args: Args) {
  const id = args.storefront ?? "en";
  if (typeof id !== "string" || !isLocale(id)) throw new InvalidParams("Unknown storefront");
  return id;
}

const TOOLS: Tool[] = [
  {
    name: "search_catalog",
    title: "Search the catalog",
    description: "Search products, collections, journal articles and pages by keyword. Every word must match. Use words in the storefront's language. Returns titles, starting prices and page URLs.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords, e.g. \"azilal\" or \"white wool\"" },
        type: { type: "string", enum: ["product", "collection", "article", "page"], description: "Only return this type" },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
        storefront: storefrontSchema,
      },
      required: ["query"],
      additionalProperties: false,
    },
    async run(args) {
      const locale = storefrontArg(args);
      if (typeof args.query !== "string" || !args.query.trim() || args.query.length > 200) throw new InvalidParams("query must be a text of 1 to 200 characters");
      const limit = args.limit === undefined ? 10 : Number(args.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new InvalidParams("limit must be a whole number from 1 to 50");
      const found = searchDocs(await getSearchDocs(locale), args.query).filter((d) => !args.type || d.type === args.type);
      const { currency } = getCatalog(locale).storefront;
      return JSON.stringify({
        total: found.length,
        results: found.slice(0, limit).map((d) => ({
          type: d.type,
          title: d.t,
          url: absolute(href(locale, docPath(d))),
          ...(d.p !== null && { priceFrom: d.p, currency }),
        })),
      });
    },
  },
  {
    name: "list_collections",
    title: "List collections",
    description: "List the shop's collections with their number of pieces and page URLs.",
    inputSchema: { type: "object", properties: { storefront: storefrontSchema }, additionalProperties: false },
    async run(args) {
      const locale = storefrontArg(args);
      const { collections } = await getShop(locale);
      return JSON.stringify(
        collections
          .filter((x) => x.kind !== "all" && x.productHandles.length)
          .map((x) => ({ title: x.title, pieces: x.productHandles.length, url: absolute(href(locale, `/collections/${x.handle}`)) })),
      );
    },
  },
  {
    name: "read_page",
    title: "Read a page",
    description: "Read a page of the site as Markdown: a product (sizes, prices, availability), collection, article, help page or policy. Takes a URL from the other tools, or a path such as /en/pages/faq.",
    inputSchema: {
      type: "object",
      properties: { url: { type: "string", description: "Page URL or path on this site" } },
      required: ["url"],
      additionalProperties: false,
    },
    async run(args) {
      if (typeof args.url !== "string") throw new InvalidParams("url is required");
      let u: URL;
      try {
        u = new URL(args.url, SITE_URL);
      } catch {
        throw new InvalidParams("url is not valid");
      }
      const bare = (h: string) => h.replace(/^www\./, "");
      if (bare(u.hostname) !== bare(new URL(SITE_URL).hostname)) throw new InvalidParams("Only pages of this site can be read");
      const path = u.pathname.replace(/\.md$/, "").split("/").filter(Boolean);
      const locale = path[0] && path[0] !== "fr" && isLocale(path[0]) ? path.shift()! : "fr";
      const md = await pageMarkdown(locale, path);
      if (md === null) throw new InvalidParams("No such page. Use search_catalog to find one.");
      return md;
    },
  },
  {
    name: "get_contact",
    title: "Contact details",
    description: "How to reach the shop: email, phone and contact page.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run() {
      return JSON.stringify({ name: SITE_NAME, email: EMAIL, phone: PHONE_LABEL, contactPage: absolute("/en/pages/contact-1") });
    },
  },
];

export const listTools = () =>
  TOOLS.map(({ run: _run, ...tool }) => ({ ...tool, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));

/** Undefined when the tool does not exist. Bad arguments come back as a tool error, so the model can correct itself. */
export async function callTool(name: unknown, args: Args) {
  const tool = TOOLS.find((x) => x.name === name);
  if (!tool) return undefined;
  try {
    return { content: [{ type: "text", text: await tool.run(args) }] };
  } catch (e) {
    if (!(e instanceof InvalidParams)) throw e;
    return { content: [{ type: "text", text: e.message }], isError: true };
  }
}
