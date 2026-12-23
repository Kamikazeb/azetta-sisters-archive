import "server-only";
import { href } from "./catalog";
import { absolute, EMAIL, PHONE, PROFILES, SITE_NAME } from "./site";
import type { LocaleCatalog } from "./types";

export const ORGANIZATION_ID = absolute("/#organization");
const WEBSITE_ID = absolute("/#website");
const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** The shop and its website, on every page. */
export function siteNodes(c: LocaleCatalog) {
  return [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: SITE_NAME,
      url: absolute("/"),
      logo: absolute("/brand/tarakna-sisters-logo.png"),
      image: absolute("/icon-512.png"),
      description: c.home.seoDescription ?? undefined,
      email: EMAIL,
      telephone: PHONE,
      contactPoint: { "@type": "ContactPoint", contactType: "customer service", email: EMAIL, telephone: PHONE, url: absolute(href(c.storefront.id, "/pages/contact-1")) },
      sameAs: PROFILES.length ? PROFILES : undefined,
    },
    {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      name: SITE_NAME,
      url: absolute("/"),
      publisher: { "@id": ORGANIZATION_ID },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${absolute(href(c.storefront.id, "/search"))}?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ];
}

export function pageNode(c: LocaleCatalog, type: string, name: string, path: string, extra: object = {}) {
  const url = absolute(href(c.storefront.id, path));
  return { "@type": type, "@id": `${url}#page`, url, name, inLanguage: c.storefront.hreflang, isPartOf: { "@id": WEBSITE_ID }, ...extra };
}

/** `trail`: [name, path without storefront prefix], from the first level below the homepage. */
export function breadcrumbs(c: LocaleCatalog, trail: [string, string][]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [[SITE_NAME, "/"], ...trail].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(href(c.storefront.id, path)) })),
  };
}

export function itemList(c: LocaleCatalog, items: { name: string; path: string }[]) {
  return {
    "@type": "ItemList",
    numberOfItems: items.length,
    itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: absolute(href(c.storefront.id, x.path)) })),
  };
}

/** Questions of the FAQ page: each h3 and the text up to the next heading. */
export function questions(html: string) {
  return html
    .split(/<h3[^>]*>/)
    .slice(1)
    .map((part) => {
      const [q, a = ""] = part.split("</h3>");
      return { "@type": "Question", name: plain(q), acceptedAnswer: { "@type": "Answer", text: plain(a.split(/<h[1-6]/)[0]) } };
    })
    .filter((x) => x.name && x.acceptedAnswer.text);
}
