"use client";
import Link from "next/link";
import { Logo } from "./Logo";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { localePath } from "@/lib/format";
import { useBag } from "./Bag";
import { BagIcon, CloseIcon, GlobeIcon, MenuIcon, SearchIcon, UserIcon } from "./Icons";

export type NavData = {
  locale: string;
  lang: string;
  currency: string;
  lines: { handle: string; title: string; image: string | null; alt: string }[];
  categories: { handle: string; title: string }[];
  pages: { story?: string; bespoke?: string; faq?: string; contact?: string; journal?: string };
  storefronts: { id: string; label: string; currency: string; lang: string }[];
  announcement: string;
};

/** Path of the current page in another storefront (handles are shared across storefronts). */
function switchPath(pathname: string, from: string, to: string) {
  const rest = from === "fr" ? pathname : pathname.replace(new RegExp(`^/${from}(?=/|$)`), "") || "/";
  return localePath(to, rest);
}

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.querySelector<HTMLElement>("a,button,input")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && el) {
        const f = [...el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,summary,[tabindex="0"]')].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, [open, onClose]);
  return ref;
}

export default function Header({ nav }: { nav: NavData }) {
  const s = t(nav.lang);
  const L = (p: string) => localePath(nav.locale, p);
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { count } = useBag();
  const [menu, setMenu] = useState(false);
  const [region, setRegion] = useState(false);
  const [mega, setMega] = useState(false);
  const closeMenu = () => setMenu(false);
  const closeRegion = () => setRegion(false);
  const menuRef = useDialog(menu, closeMenu);
  const regionRef = useDialog(region, closeRegion);
  const megaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenu(false);
    setMega(false);
    setRegion(false);
  }, [pathname]);
  useEffect(() => {
    if (!mega) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMega(false);
    const onClick = (e: MouseEvent) => {
      if (!megaRef.current?.parentElement?.contains(e.target as Node)) setMega(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [mega]);

  const active = (p: string) => (pathname === L(p) || pathname.startsWith(L(p) + "/") ? "page" : undefined);
  const current = nav.storefronts.find((x) => x.id === nav.locale);

  return (
    <>
      <a className="skip-link" href="#main">
        {s.skip}
      </a>
      <div className="announce">{nav.announcement}</div>
      <header className="site-header">
        <div className="wrap bar">
          <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
            <button type="button" className="icon-btn only-mobile" aria-label={s.menu} aria-expanded={menu} aria-controls="mobile-menu" onClick={() => setMenu(true)}>
              <MenuIcon />
            </button>
            <nav aria-label={s.shop} className="only-desktop">
              <ul className="nav-primary">
                <li>
                  <button type="button" aria-expanded={mega} aria-controls="mega-rugs" onClick={() => setMega((v) => !v)}>
                    {s.rugs}
                  </button>
                </li>
                <li>
                  <Link href={L("/collections/nos-objets-decoration-et-mobilier")} aria-current={active("/collections/nos-objets-decoration-et-mobilier")}>
                    {s.decor}
                  </Link>
                </li>
                <li>
                  <Link href={L("/collections/nos-zelliges")} aria-current={active("/collections/nos-zelliges")}>
                    {s.zellige}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
          <Link href={L("/")} className="logo" aria-label="Tarakna Sisters — home">
            <Logo className="logo-svg" />
          </Link>
          <div className="header-tools">
            <nav aria-label={s.story} className="only-desktop">
              <ul className="nav-primary" style={{ marginRight: "1rem" }}>
                <li className="nav-extra">
                  <Link href={L(`/blogs/infos`)} aria-current={active("/blogs/infos")}>
                    {s.journal}
                  </Link>
                </li>
                {nav.pages.story && (
                  <li className="nav-extra">
                    <Link href={L(`/pages/${nav.pages.story}`)} aria-current={active(`/pages/${nav.pages.story}`)}>
                      {s.story}
                    </Link>
                  </li>
                )}
                {nav.pages.bespoke && (
                  <li>
                    <Link href={L(`/pages/${nav.pages.bespoke}`)} aria-current={active(`/pages/${nav.pages.bespoke}`)}>
                      {s.bespoke}
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
            <button type="button" className="region-btn only-desktop" onClick={() => setRegion(true)} aria-haspopup="dialog" aria-label={`${s.region}: ${current?.label}`}>
              {nav.locale.toUpperCase()} · {nav.currency}
            </button>
            <Link className="icon-btn" href={L("/search")} aria-label={s.search}>
              <SearchIcon />
            </Link>
            <Link className="icon-btn" href={L("/account")} aria-label={s.account}>
              <UserIcon />
            </Link>
            <Link className="icon-btn" href={L("/cart")} aria-label={`${s.bag} (${count})`}>
              <BagIcon />
              {count > 0 && (
                <span className="badge" aria-hidden="true">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
        {mega && (
          <div className="mega" id="mega-rugs" ref={megaRef}>
            <div className="wrap mega-inner">
              <div>
                <h3>{s.rugs}</h3>
                <ul>
                  {nav.categories.map((c) => (
                    <li key={c.handle}>
                      <Link href={L(`/collections/${c.handle}`)}>{c.title}</Link>
                    </li>
                  ))}
                  <li>
                    <Link href={L("/collections/all")}>{s.allPieces}</Link>
                  </li>
                </ul>
              </div>
              <div>
                <h3>{s.lines}</h3>
                <ul>
                  {nav.lines.map((c) => (
                    <li key={c.handle}>
                      <Link href={L(`/collections/${c.handle}`)}>{c.title}</Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mega-feature">
                {nav.lines
                  .filter((l) => l.image)
                  .slice(0, 2)
                  .map((c) => (
                    <Link key={c.handle} href={L(`/collections/${c.handle}`)}>
                      <img src={c.image!} alt={c.alt} loading="lazy" />
                      {c.title}
                    </Link>
                  ))}
              </div>
            </div>
          </div>
        )}
      </header>

      {menu && (
        <>
          <div className="scrim" onClick={closeMenu} aria-hidden="true" />
          <div className="drawer" id="mobile-menu" role="dialog" aria-modal="true" aria-label={s.menu} ref={menuRef}>
            <div className="drawer-head">
              <span className="logo">
                <Logo className="logo-svg" title="Tarakna Sisters" />
              </span>
              <button type="button" className="icon-btn" aria-label={s.close} onClick={closeMenu}>
                <CloseIcon />
              </button>
            </div>
            <div className="drawer-body">
              <nav aria-label={s.menu}>
                <ul>
                  <li>
                    <details>
                      <summary>{s.rugs}</summary>
                      <ul className="sub">
                        {nav.categories.map((c) => (
                          <li key={c.handle}>
                            <Link href={L(`/collections/${c.handle}`)}>{c.title}</Link>
                          </li>
                        ))}
                        {nav.lines.map((c) => (
                          <li key={c.handle}>
                            <Link href={L(`/collections/${c.handle}`)}>{c.title}</Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                  <li>
                    <Link href={L("/collections/nos-objets-decoration-et-mobilier")}>{s.decor}</Link>
                  </li>
                  <li>
                    <Link href={L("/collections/nos-zelliges")}>{s.zellige}</Link>
                  </li>
                  <li>
                    <Link href={L("/collections/all")}>{s.allPieces}</Link>
                  </li>
                  <li>
                    <Link href={L("/blogs/infos")}>{s.journal}</Link>
                  </li>
                  {nav.pages.story && (
                    <li>
                      <Link href={L(`/pages/${nav.pages.story}`)}>{s.story}</Link>
                    </li>
                  )}
                  {nav.pages.bespoke && (
                    <li>
                      <Link href={L(`/pages/${nav.pages.bespoke}`)}>{s.bespoke}</Link>
                    </li>
                  )}
                  {nav.pages.faq && (
                    <li>
                      <Link href={L(`/pages/${nav.pages.faq}`)}>{s.faq}</Link>
                    </li>
                  )}
                  {nav.pages.contact && (
                    <li>
                      <Link href={L(`/pages/${nav.pages.contact}`)}>{s.contact}</Link>
                    </li>
                  )}
                  <li>
                    <Link href={L("/account")}>{s.account}</Link>
                  </li>
                </ul>
              </nav>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ marginTop: "2rem", width: "100%" }}
                onClick={() => {
                  setMenu(false);
                  setRegion(true);
                }}
              >
                <GlobeIcon /> {current?.label} · {nav.currency}
              </button>
            </div>
          </div>
        </>
      )}

      {region && (
        <>
          <div className="scrim" onClick={closeRegion} aria-hidden="true" />
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="region-title" ref={regionRef}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 id="region-title" className="display-s">
                {s.regionTitle}
              </h2>
              <button type="button" className="icon-btn" aria-label={s.close} onClick={closeRegion}>
                <CloseIcon />
              </button>
            </div>
            <ul className="region-grid">
              {nav.storefronts.map((sf) => (
                <li key={sf.id}>
                  <a
                    href={switchPath(pathname, nav.locale, sf.id)}
                    hrefLang={sf.lang}
                    lang={sf.lang}
                    aria-current={sf.id === nav.locale ? "true" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      const q = typeof window !== "undefined" ? window.location.search : "";
                      router.push(switchPath(pathname, nav.locale, sf.id) + q);
                    }}
                  >
                    <span>{sf.label}</span>
                    <span className="cur">{sf.currency}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </>
  );
}
