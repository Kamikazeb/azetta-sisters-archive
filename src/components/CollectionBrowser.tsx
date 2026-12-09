"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatPrice } from "@/lib/format";
import { t } from "@/lib/i18n";
import { CloseIcon } from "./Icons";
import ProductCard, { type CardProduct } from "./ProductCard";

export type BrowseItem = CardProduct & {
  i: number; // source order
  lines: string[];
  sizes: string[];
  materials: string[];
  styles: string[];
  colours: string[];
  price: number | null;
  published: string | null;
};

type FacetKey = "type" | "line" | "size" | "material" | "style" | "colour";
const FACETS: FacetKey[] = ["type", "line", "size", "material", "style", "colour"];
const PER_PAGE = 24;
const STYLE_LABELS: Record<string, string> = { azilal: "Azilal", "beni-ouarain": "Beni Ouarain", boujaad: "Boujaad", kilim: "Kilim", tamegroute: "Tamegroute", geometric: "Géométrique" };

function valuesOf(p: BrowseItem, f: FacetKey): string[] {
  switch (f) {
    case "type":
      return [p.kind];
    case "line":
      return p.lines;
    case "size":
      return p.sizes;
    case "material":
      return p.materials;
    case "style":
      return p.styles;
    case "colour":
      return p.colours;
  }
}

function sizeOrder(a: string, b: string) {
  const n = (s: string) => s.match(/\d+/g)?.map(Number) ?? [0];
  const [a1, a2 = 0] = n(a);
  const [b1, b2 = 0] = n(b);
  return a1 * a2 - b1 * b2 || a.localeCompare(b);
}

export default function CollectionBrowser({
  items,
  locale,
  lang,
  country,
  currency,
  lineTitles,
  priceBuckets,
}: {
  items: BrowseItem[];
  locale: string;
  lang: string;
  country: string;
  currency: string;
  lineTitles: Record<string, string>;
  priceBuckets: number[];
}) {
  const s = t(lang);
  const router = useRouter();
  const pathname = usePathname();
  const urlParams = useSearchParams();
  // Local mirror of the query string so controls respond instantly; the URL follows via router.replace.
  const [qs, setQs] = useState(urlParams.toString());
  useEffect(() => setQs(urlParams.toString()), [urlParams]);
  const params = useMemo(() => new URLSearchParams(qs), [qs]);
  const [drawer, setDrawer] = useState(false);
  const gridTop = useRef<HTMLDivElement>(null);

  const selected = useMemo(() => {
    const out = {} as Record<FacetKey, string[]>;
    for (const f of FACETS) out[f] = params.get(f)?.split(",").filter(Boolean) ?? [];
    return out;
  }, [params]);
  const sort = params.get("sort") ?? "featured";
  const avail = params.get("available") === "1";
  const priceSel = params.get("price");
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);

  const label = (f: FacetKey, v: string) =>
    f === "type" ? s.kinds[v] ?? v : f === "line" ? lineTitles[v] ?? v : f === "material" ? s.materials[v] ?? v : f === "colour" ? s.colours[v] ?? v : f === "style" ? STYLE_LABELS[v] ?? v : v;
  const facetTitle: Record<FacetKey, string> = { type: s.type, line: s.lines, size: s.size, material: s.material, style: s.style, colour: s.colour };
  const money = (n: number) => formatPrice({ amount: n, currency }, lang, country);
  const buckets = useMemo(() => {
    const b: { id: string; label: string; test: (p: number) => boolean }[] = [];
    priceBuckets.forEach((edge, i) => {
      const lo = i === 0 ? 0 : priceBuckets[i - 1];
      b.push({ id: String(i), label: i === 0 ? s.under(money(edge)) : `${money(lo)} – ${money(edge)}`, test: (p) => p >= lo && p < edge });
    });
    const last = priceBuckets[priceBuckets.length - 1];
    if (last !== undefined) b.push({ id: String(priceBuckets.length), label: s.over(money(last)), test: (p) => p >= last });
    return b;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceBuckets, lang]);

  const matches = (p: BrowseItem, skip?: FacetKey | "price" | "available") => {
    for (const f of FACETS) {
      if (f === skip || !selected[f].length) continue;
      const vals = valuesOf(p, f);
      if (!selected[f].some((v) => vals.includes(v))) return false;
    }
    if (skip !== "available" && avail && p.available === false) return false;
    if (skip !== "price" && priceSel) {
      const b = buckets.find((x) => x.id === priceSel);
      if (b && (p.price === null || !b.test(p.price))) return false;
    }
    return true;
  };

  const filtered = useMemo(() => {
    const list = items.filter((p) => matches(p));
    const byPrice = (a: BrowseItem, b: BrowseItem) => (a.price ?? Infinity) - (b.price ?? Infinity);
    switch (sort) {
      case "newest":
        list.sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "") || a.i - b.i);
        break;
      case "price-asc":
        list.sort(byPrice);
        break;
      case "price-desc":
        list.sort((a, b) => -byPrice(a, b));
        break;
      case "title":
        list.sort((a, b) => a.title.localeCompare(b.title, lang, { numeric: true }));
        break;
      default:
        list.sort((a, b) => a.i - b.i);
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, selected, sort, avail, priceSel]);

  // Facet options with counts (counts respect the other active filters).
  const options = useMemo(() => {
    const out = {} as Record<FacetKey, { v: string; n: number }[]>;
    for (const f of FACETS) {
      const counts = new Map<string, number>();
      const pool = items.filter((p) => matches(p, f));
      for (const p of items) for (const v of valuesOf(p, f)) counts.set(v, counts.get(v) ?? 0);
      for (const p of pool) for (const v of valuesOf(p, f)) counts.set(v, (counts.get(v) ?? 0) + 1);
      let list = [...counts].map(([v, n]) => ({ v, n }));
      list = f === "size" ? list.sort((a, b) => sizeOrder(a.v, b.v)) : list.sort((a, b) => label(f, a.v).localeCompare(label(f, b.v), lang));
      out[f] = list;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, selected, avail, priceSel, lang]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  const update = (mut: (q: URLSearchParams) => void, keepPage = false) => {
    const q = new URLSearchParams(params.toString());
    mut(q);
    if (!keepPage) q.delete("page");
    const next = q.toString();
    setQs(next);
    router.replace(`${pathname}${next ? `?${next}` : ""}`, { scroll: false });
  };
  const clearAll = () => {
    setQs("");
    router.replace(pathname, { scroll: false });
  };
  const toggle = (f: FacetKey, v: string) =>
    update((q) => {
      const cur = new Set(selected[f]);
      cur.has(v) ? cur.delete(v) : cur.add(v);
      cur.size ? q.set(f, [...cur].join(",")) : q.delete(f);
    });
  const pageHref = (n: number) => {
    const q = new URLSearchParams(params.toString());
    n > 1 ? q.set("page", String(n)) : q.delete("page");
    const qs = q.toString();
    return `${pathname}${qs ? `?${qs}` : ""}`;
  };
  const active = FACETS.flatMap((f) => selected[f].map((v) => ({ f, v })));
  const hasFilters = active.length > 0 || avail || !!priceSel;

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawer]);

  const facetPanel = (idp: string) => (
    <div>
      <div className="facet">
        <fieldset>
          <legend>{s.availability}</legend>
          <label>
            <input type="checkbox" checked={avail} onChange={() => update((q) => (avail ? q.delete("available") : q.set("available", "1")))} />
            {s.inStockOnly}
          </label>
        </fieldset>
      </div>
      {FACETS.map((f) =>
        options[f].length > 1 ? (
          <div className="facet" key={f}>
            <fieldset>
              <legend>{facetTitle[f]}</legend>
              {options[f].map(({ v, n }) => (
                <label key={v}>
                  <input type="checkbox" checked={selected[f].includes(v)} onChange={() => toggle(f, v)} disabled={n === 0 && !selected[f].includes(v)} id={`${idp}-${f}-${v}`} />
                  {label(f, v)}
                  <span className="n">{n}</span>
                </label>
              ))}
            </fieldset>
          </div>
        ) : null,
      )}
      {buckets.length > 1 && (
        <div className="facet">
          <fieldset>
            <legend>{s.price}</legend>
            {buckets.map((b) => (
              <label key={b.id}>
                <input type="radio" name={`${idp}-price`} checked={priceSel === b.id} onChange={() => update((q) => q.set("price", b.id))} onClick={() => priceSel === b.id && update((q) => q.delete("price"))} />
                {b.label}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );

  return (
    <div ref={gridTop}>
      <div className="toolbar">
        <div className="toolbar-left">
          <button type="button" className="filter-toggle only-mobile" onClick={() => setDrawer(true)} aria-haspopup="dialog" style={{ display: undefined }}>
            {s.filter}
            {hasFilters ? ` (${active.length + (avail ? 1 : 0) + (priceSel ? 1 : 0)})` : ""}
          </button>
          <span aria-live="polite" className="muted" style={{ fontSize: "0.88rem" }}>
            {s.results(filtered.length)}
          </span>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontSize: "0.85rem" }}>
          <span className="only-desktop">{s.sortBy}</span>
          <select value={sort} onChange={(e) => update((q) => (e.target.value === "featured" ? q.delete("sort") : q.set("sort", e.target.value)))} aria-label={s.sortBy}>
            <option value="featured">{s.sortFeatured}</option>
            <option value="newest">{s.sortNewest}</option>
            <option value="price-asc">{s.sortPriceAsc}</option>
            <option value="price-desc">{s.sortPriceDesc}</option>
            <option value="title">{s.sortTitle}</option>
          </select>
        </label>
      </div>

      <div className="browse">
        <aside className="facets" aria-label={s.filter}>
          {facetPanel("d")}
        </aside>
        <div>
          {hasFilters && (
            <div className="chips" style={{ marginBottom: "1.5rem" }}>
              {active.map(({ f, v }) => (
                <button key={`${f}-${v}`} type="button" className="chip" onClick={() => toggle(f, v)} aria-label={`${s.remove}: ${label(f, v)}`}>
                  {label(f, v)} ×
                </button>
              ))}
              {avail && (
                <button type="button" className="chip" onClick={() => update((q) => q.delete("available"))}>
                  {s.inStockOnly} ×
                </button>
              )}
              {priceSel && (
                <button type="button" className="chip" onClick={() => update((q) => q.delete("price"))}>
                  {buckets.find((b) => b.id === priceSel)?.label} ×
                </button>
              )}
              <button type="button" className="chip" style={{ borderColor: "var(--ink)" }} onClick={clearAll}>
                {s.clearAll}
              </button>
            </div>
          )}
          {shown.length ? (
            <div className="grid" style={{ ["--cols" as string]: 3 }}>
              {shown.map((p, i) => (
                <ProductCard key={p.handle} p={p} locale={locale} lang={lang} country={country} priority={i < 3} />
              ))}
            </div>
          ) : (
            <div className="empty">
              <p className="display-s">{s.noResults}</p>
              <button type="button" className="btn btn-ghost" style={{ marginTop: "1.5rem" }} onClick={clearAll}>
                {s.clearAll}
              </button>
            </div>
          )}
          {pages > 1 && (
            <nav className="pager" aria-label={s.pageOf(current, pages)}>
              {current > 1 ? <a href={pageHref(current - 1)}>← {s.previous}</a> : <span className="disabled">← {s.previous}</span>}
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <a key={n} href={pageHref(n)} aria-current={n === current ? "page" : undefined} aria-label={s.pageOf(n, pages)}>
                  {n}
                </a>
              ))}
              {current < pages ? <a href={pageHref(current + 1)}>{s.next} →</a> : <span className="disabled">{s.next} →</span>}
            </nav>
          )}
        </div>
      </div>

      {drawer && (
        <>
          <div className="scrim" onClick={() => setDrawer(false)} aria-hidden="true" />
          <div className="drawer right" role="dialog" aria-modal="true" aria-label={s.filter}>
            <div className="drawer-head">
              <span className="eyebrow">{s.filter}</span>
              <button type="button" className="icon-btn" aria-label={s.close} onClick={() => setDrawer(false)} autoFocus>
                <CloseIcon />
              </button>
            </div>
            <div className="drawer-body">{facetPanel("m")}</div>
            <div style={{ padding: "1rem var(--gutter)", borderTop: "1px solid var(--rule)", display: "flex", gap: "0.75rem", position: "sticky", bottom: 0, background: "var(--paper)" }}>
              <button type="button" className="btn btn-ghost" onClick={clearAll}>
                {s.clearAll}
              </button>
              <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setDrawer(false)}>
                {s.showResults} ({filtered.length})
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
