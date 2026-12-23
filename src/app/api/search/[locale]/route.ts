import { NextResponse } from "next/server";
import { isLocale, storefronts } from "@/lib/catalog";
import { getSearchDocs } from "@/lib/search-docs";

export const revalidate = 300;

export function generateStaticParams() {
  return storefronts().map((s) => ({ locale: s.id }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return NextResponse.json([], { status: 404 });
  return NextResponse.json(await getSearchDocs(locale));
}
