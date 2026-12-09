import { SOURCE_ORIGIN } from "./config";

/**
 * Normalize a Shopify CDN image URL (any of its forms) to a stable asset key.
 *   //www.azettasisters.com/cdn/shop/files/x.jpg?v=1&width=800
 *   https://cdn.shopify.com/s/files/1/0915/8810/0439/files/x.jpg?v=1
 * both → { key: "files/x.jpg", file: "_assets/files/x.jpg" }
 */
export function assetKey(src: string): { key: string; file: string; kind: string; name: string } | null {
  let u: URL;
  try {
    u = new URL(src.startsWith("//") ? `https:${src}` : src, SOURCE_ORIGIN);
  } catch {
    return null;
  }
  const m = u.pathname.match(/\/(?:cdn\/shop|s\/files\/\d+\/\d+\/\d+\/\d+)\/(files|collections|articles|products)\/(.+)$/);
  if (!m) return null;
  const name = decodeURIComponent(m[2]).replace(/[^\w.\-]+/g, "_");
  return { key: `${m[1]}/${name}`, file: `_assets/${m[1]}/${name}`, kind: m[1], name };
}
