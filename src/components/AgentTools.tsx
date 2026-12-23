"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { localePath } from "@/lib/format";
import { docPath, searchDocs } from "@/lib/search";
import type { SearchDoc } from "@/lib/types";

/**
 * WebMCP: read-only tools for agents working in the visitor's browser.
 * The API is still moving: `navigator.modelContext` and `document.modelContext` take a flat tool,
 * the current draft's `window.toolManager` takes the description under `naturalLanguageProperties`.
 */
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  outputSchema: object;
  annotations: object;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
};
type Registry = { registerTool?: (tool: object, options?: { signal: AbortSignal }) => unknown; unregisterTool?: (name: string) => unknown };

const text = (x: unknown) => ({ content: [{ type: "text", text: typeof x === "string" ? x : JSON.stringify(x) }] });
const outputSchema = {
  type: "object",
  properties: { content: { type: "array", items: { type: "object", properties: { type: { type: "string" }, text: { type: "string" } } } } },
  required: ["content"],
};
const annotations = { readOnlyHint: true };

export default function AgentTools({ locale, currency }: { locale: string; currency: string }) {
  const router = useRouter();

  useEffect(() => {
    /** Same-site path from what an agent passes, or null. */
    const sitePath = (input: unknown) => {
      try {
        const u = new URL(String(input), location.origin);
        return u.origin === location.origin ? u.pathname : null;
      } catch {
        return null;
      }
    };
    const url = { type: "string", description: "Page URL or path on this site, e.g. from search_catalog" };
    const tools: Tool[] = [
      {
        name: "search_catalog",
        title: "Search the catalog",
        description: `Search this shop's rugs, decor, collections, journal and help pages by keyword, in the language of the page. Every word must match. Prices are in ${currency}.`,
        inputSchema: { type: "object", properties: { query: { type: "string", description: "Keywords, e.g. azilal" } }, required: ["query"] },
        outputSchema,
        annotations,
        async execute({ query }) {
          const res = await fetch(`/api/search/${locale}`);
          if (!res.ok) return text("Search is unavailable, try again later.");
          const found = searchDocs((await res.json()) as SearchDoc[], String(query ?? ""));
          return text({
            total: found.length,
            results: found.slice(0, 20).map((d) => ({ type: d.type, title: d.t, url: location.origin + localePath(locale, docPath(d)), ...(d.p !== null && { priceFrom: d.p, currency }) })),
          });
        },
      },
      {
        name: "read_page",
        title: "Read a page",
        description: "Read a product (sizes, prices, availability), collection, article, help page or policy of this shop as Markdown, without leaving the current page.",
        inputSchema: { type: "object", properties: { url }, required: ["url"] },
        outputSchema,
        annotations,
        async execute(input) {
          const path = sitePath(input.url);
          if (!path) return text("Only pages of this site can be read.");
          const res = await fetch(path === "/" ? "/index.md" : `${path.replace(/\/$|\.md$/, "")}.md`);
          return text(res.ok ? await res.text() : "No such page. Use search_catalog to find one.");
        },
      },
      {
        name: "open_page",
        title: "Open a page",
        description: "Show a page of this shop to the visitor, for example a product found with search_catalog.",
        inputSchema: { type: "object", properties: { url }, required: ["url"] },
        outputSchema,
        annotations: { readOnlyHint: false },
        async execute(input) {
          const path = sitePath(input.url);
          if (!path) return text("Only pages of this site can be opened.");
          router.push(path);
          return text(`Opening ${path}`);
        },
      },
    ];

    const ac = new AbortController();
    const legacy = new Set<Registry>();
    const register = (registry: Registry, tool: object) => {
      // An unsupported or changed API must never affect the visitor.
      try {
        Promise.resolve(registry.registerTool!(tool, { signal: ac.signal })).catch(() => {});
      } catch {}
    };
    for (const registry of new Set([(navigator as { modelContext?: Registry }).modelContext, (document as { modelContext?: Registry }).modelContext])) {
      if (!registry?.registerTool) continue;
      legacy.add(registry);
      for (const tool of tools) register(registry, tool);
    }
    const manager = (window as { toolManager?: Registry }).toolManager;
    if (manager?.registerTool && !legacy.size) {
      for (const { name, execute, ...naturalLanguageProperties } of tools) register(manager, { name, execute, naturalLanguageProperties });
    }
    return () => {
      ac.abort();
      for (const registry of legacy) {
        for (const tool of tools) {
          try {
            registry.unregisterTool?.(tool.name);
          } catch {}
        }
      }
    };
  }, [locale, currency, router]);

  return null;
}
