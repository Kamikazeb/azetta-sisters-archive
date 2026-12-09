import "server-only";
import type { CardProduct } from "@/components/ProductCard";
import type { Media, Product } from "./types";

export function img(m: Media | null | undefined, small = false) {
  if (!m) return null;
  return (small ? m.srcSmall ?? m.src : m.src) ?? m.sourceUrl;
}

export function toCard(p: Product): CardProduct {
  const a = p.images[0];
  const b = p.images[1];
  return {
    handle: p.handle,
    title: p.title,
    image: a ? { src: img(a, true)!, alt: a.alt ?? p.title, w: a.width, h: a.height } : null,
    image2: b ? { src: img(b, true)!, alt: b.alt ?? "" } : null,
    priceMin: p.priceMin,
    priceVaries: !!p.priceMin && !!p.priceMax && p.priceMin.amount !== p.priceMax.amount,
    available: p.available,
    kind: p.kind,
  };
}
