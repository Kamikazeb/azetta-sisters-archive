/**
 * Verifies that every captured source page has a working storefront route.
 *
 *   npm run build && npm start &   # in another shell
 *   npm run verify:routes          # BASE_URL defaults to http://localhost:3000
 *
 * Reads reports/coverage.json (source URL → storefront route, written by the importer),
 * requests every route on the running server, and also requests each original source
 * path (to confirm preserved URLs / redirects resolve). Writes reports/routes.md.
 */
import fs from "node:fs";
import path from "node:path";
import pLimit from "p-limit";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ROOT = path.resolve(__dirname, "..");

async function status(url: string): Promise<{ code: number; final: string }> {
  const res = await fetch(url, { redirect: "follow" });
  await res.arrayBuffer();
  return { code: res.status, final: res.url };
}

async function main() {
  const cov = JSON.parse(fs.readFileSync(path.join(ROOT, "reports", "coverage.json"), "utf8"));
  const routes: Record<string, string> = cov.routes;
  const entries = Object.entries(routes);
  const limit = pLimit(16);
  const failures: string[] = [];
  let ok = 0;
  let preserved = 0;
  await Promise.all(
    entries.map(([source, route]) =>
      limit(async () => {
        // The storefront serves French at "/" (route ids use "/fr" internally).
        const storefrontPath = route.replace(/^\/fr(?=\/|$|\?)/, "") || "/";
        const src = new URL(source);
        const sourcePath = src.pathname + src.search;
        const [a, b] = await Promise.all([status(BASE + storefrontPath), status(BASE + sourcePath)]);
        if (a.code === 200) ok++;
        else failures.push(`${a.code} ${storefrontPath} (from ${source})`);
        if (b.code === 200) preserved++;
        else failures.push(`${b.code} source path ${sourcePath} not served`);
      }),
    ),
  );
  const md = [
    "# Route verification",
    "",
    `Server: ${BASE} · ${new Date().toISOString()}`,
    "",
    `| check | passing | total |`,
    `|---|---:|---:|`,
    `| Captured page → storefront route returns 200 | ${ok} | ${entries.length} |`,
    `| Original source path (same URL) resolves to 200 | ${preserved} | ${entries.length} |`,
    "",
    failures.length ? "## Failures\n\n" + failures.map((f) => `- ${f}`).join("\n") : "No failures.",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(ROOT, "reports", "routes.md"), md);
  console.log(`routes: ${ok}/${entries.length} storefront routes OK · ${preserved}/${entries.length} source paths preserved · ${failures.length} failures`);
  if (failures.length) {
    console.log(failures.slice(0, 20).join("\n"));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
