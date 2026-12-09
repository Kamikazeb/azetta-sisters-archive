import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { clearShopCache } from "@/lib/shop";

/** Called by the shop backend after catalog changes, so the site shows them right away. */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || req.headers.get("x-revalidate-secret") !== secret) return NextResponse.json({ ok: false }, { status: 401 });
  clearShopCache();
  revalidateTag("shop");
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
