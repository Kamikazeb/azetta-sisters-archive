import type { SearchDoc } from "./types";

/** Catalog search, shared by the search page, the in-browser agent tools and the MCP server. */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[×x]/g, " x ");

function score(d: SearchDoc, terms: string[]) {
  const title = fold(d.t);
  const col = fold(d.c);
  const extra = fold(`${d.x} ${d.k}`);
  let total = 0;
  for (const term of terms) {
    let s = 0;
    if (title.split(/\W+/).some((w) => w.startsWith(term))) s += 6;
    else if (title.includes(term)) s += 4;
    if (col.includes(term)) s += 2;
    if (extra.includes(term)) s += 1;
    if (!s) return 0; // every term must match somewhere
    total += s;
  }
  return total + (d.type === "product" ? 0.5 : 0);
}

export function searchDocs(docs: SearchDoc[], q: string): SearchDoc[] {
  const terms = fold(q).split(/\s+/).filter((x) => x.length > 1);
  if (!terms.length) return [];
  return docs
    .map((d) => ({ d, s: score(d, terms) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.d);
}

const SECTION: Record<SearchDoc["type"], string> = { product: "products", collection: "collections", article: "blogs", page: "pages" };
/** Path of a search result, without the storefront prefix. */
export const docPath = (d: SearchDoc) => `/${SECTION[d.type]}/${d.h}`;
