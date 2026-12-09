"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatPrice, localePath } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { SearchDoc } from "@/lib/types";
import { SearchIcon } from "./Icons";

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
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

export default function SearchView({ locale, lang, country, currency }: { locale: string; lang: string; country: string; currency: string }) {
  const s = t(lang);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [docs, setDocs] = useState<SearchDoc[] | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`/search/${locale}.json`)
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => setDocs([]));
    input.current?.focus();
  }, [locale]);

  useEffect(() => {
    const id = setTimeout(() => {
      const next = q.trim() ? `${pathname}?q=${encodeURIComponent(q.trim())}` : pathname;
      router.replace(next, { scroll: false });
    }, 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const results = useMemo(() => {
    const terms = fold(q).split(/\s+/).filter((x) => x.length > 1);
    if (!docs || !terms.length) return [];
    return docs
      .map((d) => ({ d, s: score(d, terms) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.d);
  }, [docs, q]);

  const groups: { key: SearchDoc["type"]; title: string }[] = [
    { key: "product", title: s.products },
    { key: "collection", title: s.collections },
    { key: "article", title: s.articles },
    { key: "page", title: s.pages },
  ];
  const hrefFor = (d: SearchDoc) =>
    localePath(locale, d.type === "product" ? `/products/${d.h}` : d.type === "collection" ? `/collections/${d.h}` : d.type === "article" ? `/blogs/${d.h}` : `/pages/${d.h}`);

  return (
    <div>
      <form
        role="search"
        className="search-field"
        onSubmit={(e) => {
          e.preventDefault();
          input.current?.blur();
        }}
      >
        <label htmlFor="q" className="sr-only">
          {s.search}
        </label>
        <SearchIcon />
        <input ref={input} id="q" name="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.searchPlaceholder} autoComplete="off" />
      </form>
      <p aria-live="polite" className="muted" style={{ marginTop: "1rem" }}>
        {q.trim().length > 1 && docs ? s.searchResults(results.length, q.trim()) : " "}
      </p>
      <div style={{ display: "grid", gap: "3rem", marginTop: "2rem" }}>
        {groups.map((g) => {
          const list = results.filter((r) => r.type === g.key);
          if (!list.length) return null;
          return (
            <section key={g.key} aria-label={g.title}>
              <h2 className="eyebrow" style={{ marginBottom: "0.5rem" }}>
                {g.title} · {list.length}
              </h2>
              <ul className="result-list">
                {list.slice(0, g.key === "product" ? 48 : 12).map((d) => (
                  <li key={`${d.type}-${d.h}`}>
                    <Link href={hrefFor(d)}>
                      {d.img ? <img className="thumb" src={d.img} alt="" loading="lazy" /> : <span className="thumb" />}
                      <span>
                        <span className="display-s" style={{ display: "block" }}>
                          {d.t}
                        </span>
                        <span className="muted" style={{ fontSize: "0.85rem" }}>
                          {d.type === "product" ? [s.kinds[d.k], d.c.split(" ").length < 6 ? d.c : "", d.p !== null ? formatPrice({ amount: d.p, currency }, lang, country) : ""].filter(Boolean).join(" · ") : d.x.slice(0, 120)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
