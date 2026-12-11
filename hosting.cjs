#!/usr/bin/env node
/**
 * Build and start for hosts that run one Node.js app per repository checkout,
 * such as Hostinger's Node.js web apps:
 *
 *   build command:  npm run build
 *   start command:  npm start          (or entry file: hosting.cjs)
 *
 * One repository, two apps, chosen with the APP environment variable:
 *   (not set)     the website (Next.js)
 *   APP=backend   the shop backend and admin (Medusa, in backend/)
 *
 * The backend sets itself up on start: database tables, catalog (first deploy),
 * admin login (ADMIN_EMAIL / ADMIN_PASSWORD). No terminal needed.
 */
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const ROOT = __dirname;
const BACKEND = path.join(ROOT, "backend");
const SERVER = path.join(BACKEND, ".medusa", "server");
const APP = (process.env.APP || "website").toLowerCase();
const command = process.argv[2] || "start";

const log = (...a) => console.log(`[hosting:${APP}]`, ...a);
const bin = (dir, name) => path.join(dir, "node_modules", ".bin", process.platform === "win32" ? `${name}.cmd` : name);

function run(cmd, args, cwd, extraEnv = {}) {
  log(`$ ${[cmd, ...args].join(" ")}  (in ${path.relative(ROOT, cwd) || "."})`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, ...extraEnv } });
  if (r.status !== 0) {
    log(`failed (${r.status ?? r.signal})`);
    process.exit(r.status || 1);
  }
}

/** Start a long-running process, pass signals through, exit with it. */
function serve(cmd, args, cwd, extraEnv = {}) {
  log(`$ ${[cmd, ...args].join(" ")}  (in ${path.relative(ROOT, cwd) || "."})`);
  const child = spawn(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, ...extraEnv } });
  for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sig, () => child.kill(sig));
  child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
  return child;
}

function waitForHealth(port, timeoutMs) {
  const until = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const tick = () => {
      const req = http.get({ host: "127.0.0.1", port, path: "/health", timeout: 3000 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve(true);
        retry();
      });
      req.on("error", retry);
      req.on("timeout", () => req.destroy());
    };
    const retry = () => (Date.now() > until ? resolve(false) : setTimeout(tick, 2000));
    tick();
  });
}

// ---------------------------------------------------------------- website
function websiteBuild() {
  run(bin(ROOT, "next"), ["build"], ROOT);
}
function websiteStart() {
  serve(bin(ROOT, "next"), ["start", "-p", process.env.PORT || "3000"], ROOT);
}

// ---------------------------------------------------------------- backend
function backendBuild() {
  // The host installs the root (website) dependencies; the backend has its own.
  run("npm", ["ci", "--include=dev", "--no-audit", "--no-fund", "--loglevel=error"], BACKEND);
  run(bin(BACKEND, "medusa"), ["build"], BACKEND);
  // The build folder runs with the backend's installed packages.
  const nm = path.join(SERVER, "node_modules");
  if (!fs.existsSync(nm)) fs.symlinkSync(path.join(BACKEND, "node_modules"), nm, "dir");
  log("backend built");
}

async function backendStart() {
  if (!fs.existsSync(path.join(SERVER, "medusa-config.js"))) {
    log("no backend build found, building first");
    backendBuild();
  }
  const medusa = bin(BACKEND, "medusa");
  const env = {
    NODE_ENV: process.env.NODE_ENV || "production",
    CATALOG_DIR: process.env.CATALOG_DIR || path.join(ROOT, "data", "catalog"),
    MEDUSA_DISABLE_TELEMETRY: process.env.MEDUSA_DISABLE_TELEMETRY || "true",
  };
  // Database tables (quick when already up to date).
  run(medusa, ["db:migrate"], SERVER, env);

  const port = Number(process.env.PORT || 9000);
  serve(medusa, ["start"], SERVER, { ...env, PORT: String(port) });

  if (process.env.AUTO_SETUP === "false") return;
  // First start after a deploy: load the catalog (skips what exists) and create the admin login,
  // in the background once the server answers, so the site is reachable meanwhile.
  const marker = path.join(SERVER, ".setup-done");
  if (fs.existsSync(marker)) return;
  if (!(await waitForHealth(port, 10 * 60 * 1000))) return log("server not healthy; skipping setup");
  log("setting up: catalog and admin login (first start after a deploy; can take several minutes)");
  const seed = spawnSync(medusa, ["exec", "./src/scripts/seed.js"], { cwd: SERVER, stdio: "inherit", env: { ...process.env, ...env } });
  if (seed.status !== 0) return log("catalog setup failed; it runs again on the next start");
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const user = spawnSync(medusa, ["user", "-e", process.env.ADMIN_EMAIL, "-p", process.env.ADMIN_PASSWORD], {
      cwd: SERVER,
      stdio: "pipe",
      env: { ...process.env, ...env },
    });
    log(user.status === 0 ? `admin login created: ${process.env.ADMIN_EMAIL}` : `admin login ${process.env.ADMIN_EMAIL} already exists or could not be created`);
  }
  fs.writeFileSync(marker, new Date().toISOString());
  log("setup done");
}

// ---------------------------------------------------------------- main
const actions = {
  website: { build: websiteBuild, start: websiteStart },
  backend: { build: backendBuild, start: backendStart },
};
const action = actions[APP]?.[command];
if (!action) {
  console.error(`Unknown APP "${APP}" or command "${command}". Use APP=website|backend and build|start.`);
  process.exit(1);
}
Promise.resolve(action()).catch((e) => {
  console.error(e);
  process.exit(1);
});
