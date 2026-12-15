#!/usr/bin/env node
/**
 * Build and start for hosts that run one Node.js app per repository checkout,
 * such as Hostinger's Node.js web apps (LiteSpeed / Passenger):
 *
 *   build command:  npm run build
 *   entry file:     hosting.cjs        (or start command: npm start)
 *
 * One repository, two apps, chosen with the APP environment variable:
 *   (not set)     the website (Next.js)
 *   APP=backend   the shop backend and admin (Medusa, in backend/)
 *
 * Backend: the build also updates the database, loads the catalog (skips what
 * exists) and creates the admin login (ADMIN_EMAIL / ADMIN_PASSWORD). The
 * server then runs inside this process, because LiteSpeed only connects the
 * server that its startup file opens itself. No terminal needed.
 */
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const BACKEND = path.join(ROOT, "backend");
const SERVER = path.join(BACKEND, ".medusa", "server");
// The host publishes builds without folders named node_modules below the root,
// so the backend's packages are kept under this name and linked at start.
const MODULES = path.join(BACKEND, "_modules");
const APP = (process.env.APP || "website").toLowerCase();
const command = process.argv[2] || "start";

const log = (...a) => console.log(`[hosting:${APP}]`, ...a);
const exists = (p) => {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
};
const bin = (dir, name) => path.join(dir, "node_modules", ".bin", process.platform === "win32" ? `${name}.cmd` : name);
// npm next to the running node (hosting panels often start node without npm on PATH)
const NPM = exists(path.join(path.dirname(process.execPath), "npm")) ? path.join(path.dirname(process.execPath), "npm") : "npm";

function run(cmd, args, cwd, extraEnv = {}, { fatal = true, timeoutMs } = {}) {
  log(`$ ${[path.basename(cmd), ...args].join(" ")}  (in ${path.relative(ROOT, cwd) || "."})`);
  const r = spawnSync(cmd, args, { cwd, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, ...extraEnv }, timeout: timeoutMs });
  if (r.status !== 0) {
    log(`failed (${r.status ?? r.signal ?? r.error?.code})`);
    if (fatal) process.exit(r.status || 1);
    return false;
  }
  return true;
}

// ---------------------------------------------------------------- website
function websiteBuild() {
  run(bin(ROOT, "next"), ["build"], ROOT);
}
function websiteStart() {
  const child = spawn(bin(ROOT, "next"), ["start", "-p", process.env.PORT || "3000"], { cwd: ROOT, stdio: "inherit" });
  for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sig, () => child.kill(sig));
  child.on("exit", (code) => process.exit(code ?? 1));
}

// ---------------------------------------------------------------- backend
const backendEnv = () => ({
  NODE_ENV: process.env.NODE_ENV || "production",
  CATALOG_DIR: process.env.CATALOG_DIR || path.join(ROOT, "data", "catalog"),
  MEDUSA_DISABLE_TELEMETRY: process.env.MEDUSA_DISABLE_TELEMETRY || "true",
});

/** backend/node_modules and .medusa/server/node_modules → backend/_modules */
function linkModules() {
  for (const [link, target] of [
    [path.join(BACKEND, "node_modules"), "_modules"],
    [path.join(SERVER, "node_modules"), path.join("..", "..", "_modules")],
  ]) {
    if (!exists(path.dirname(link))) continue;
    try {
      const st = fs.lstatSync(link);
      if (st.isSymbolicLink() || !st.isDirectory()) fs.rmSync(link, { force: true });
      else continue; // a real folder: leave it
    } catch {}
    fs.symlinkSync(target, link, "dir");
  }
}

const medusaBin = () => path.join(MODULES, ".bin", "medusa");

/** Load the catalog and create the admin login. Returns true when the catalog is complete. */
function setup(fatal) {
  const env = backendEnv();
  const ok = run(medusaBin(), ["exec", "./src/scripts/seed.js"], SERVER, env, { fatal, timeoutMs: 25 * 60 * 1000 });
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const r = spawnSync(medusaBin(), ["user", "-e", process.env.ADMIN_EMAIL, "-p", process.env.ADMIN_PASSWORD], {
      cwd: SERVER,
      stdio: "pipe",
      env: { ...process.env, ...env },
    });
    log(r.status === 0 ? `admin login created: ${process.env.ADMIN_EMAIL}` : `admin login ${process.env.ADMIN_EMAIL} already exists or could not be created`);
  }
  if (ok) fs.writeFileSync(path.join(SERVER, ".setup-done"), new Date().toISOString());
  return ok;
}

function backendBuild() {
  // The host installs the root (website) dependencies; the backend has its own.
  if (exists(MODULES) && !fs.lstatSync(MODULES).isSymbolicLink()) fs.rmSync(MODULES, { recursive: true, force: true });
  const nm = path.join(BACKEND, "node_modules");
  if (exists(nm) && fs.lstatSync(nm).isSymbolicLink()) fs.rmSync(nm, { force: true });
  run(NPM, ["ci", "--include=dev", "--no-audit", "--no-fund", "--loglevel=error"], BACKEND);
  run(bin(BACKEND, "medusa"), ["build"], BACKEND);
  fs.renameSync(nm, MODULES);
  linkModules();
  log("backend built");

  if (!process.env.DATABASE_URL) return log("DATABASE_URL not set: database setup runs at start");
  // Database tables now, so the server starts quickly. A failure stops the deploy and the current version stays live.
  run(medusaBin(), ["db:migrate"], SERVER, backendEnv());
  fs.writeFileSync(path.join(SERVER, ".migrated"), new Date().toISOString());
  if (process.env.AUTO_SETUP === "false") return;
  log("loading the catalog and admin login (skips what exists)");
  if (!setup(false)) log("catalog setup did not finish; it continues when the server starts");
}

/**
 * Medusa loads the admin with import() of a CommonJS package. Under Hostinger's LiteSpeed runner
 * that import comes back without its named exports ("serve is not a function"). Same loader,
 * production branch, with require().
 */
function patchAdminLoader() {
  const medusaDist = path.join(MODULES, "@medusajs", "medusa", "dist");
  const loader = require(path.join(medusaDist, "loaders", "admin.js"));
  const { ADMIN_RELATIVE_OUTPUT_DIR } = require(path.join(medusaDist, "utils"));
  const original = loader.default;
  loader.default = async function adminLoader(args) {
    if (process.env.NODE_ENV === "development") return original(args);
    const { app, configModule, rootDirectory, plugins } = args;
    const sources = [];
    const pluginAdminPaths = [];
    for (const plugin of plugins) {
      if (!plugin.admin) continue;
      if (plugin.admin.type === "local") sources.push(plugin.admin.resolve);
      else pluginAdminPaths.push(plugin.admin.resolve);
    }
    const options = {
      disable: false,
      sources,
      plugins: pluginAdminPaths,
      ...configModule.admin,
      outDir: path.join(rootDirectory, ADMIN_RELATIVE_OUTPUT_DIR),
    };
    if (options.disable) return app;
    const { serve } = require(require.resolve("@medusajs/admin-bundler", { paths: [medusaDist] }));
    app.use(options.path, await serve(options));
    return app;
  };
}

function backendStart() {
  // Under LiteSpeed, opening process.stdin fails (EEXIST), and Node opens it whenever an ES module
  // imports "process". The server reads no input: give it an empty stream.
  try {
    process.stdin; // eslint-disable-line no-unused-expressions
  } catch {
    const { Readable } = require("node:stream");
    const empty = new Readable({ read() {} });
    empty.setRawMode = () => empty;
    empty.isTTY = false;
    Object.defineProperty(process, "stdin", { configurable: true, enumerable: true, get: () => empty });
  }
  // Diagnostics: the host stops processes silently (memory, idle), so say what is happening.
  const mb = () => `${Math.round(process.memoryUsage().rss / 1048576)} MB`;
  const started = Date.now();
  const tick = setInterval(() => log(`starting… ${Math.round((Date.now() - started) / 1000)}s, memory ${mb()}`), 2000);
  process.on("exit", (code) => log(`exit ${code}, memory ${mb()}`));
  for (const sig of ["SIGTERM", "SIGINT", "SIGHUP", "SIGUSR1", "SIGUSR2"]) {
    process.on(sig, () => {
      log(`received ${sig}, memory ${mb()}`);
      process.exit(0);
    });
  }
  process.on("uncaughtException", (e) => {
    log("uncaught", e && e.stack ? e.stack : e);
    process.exit(1);
  });
  process.on("unhandledRejection", (e) => log("unhandled rejection", e && e.stack ? e.stack : e));
  const env = backendEnv();
  Object.assign(process.env, env);
  if (!exists(path.join(SERVER, "medusa-config.js"))) {
    log("no backend build found: run the build first (APP=backend npm run build)");
    process.exit(1);
  }
  if (!exists(medusaBin())) {
    log("backend packages missing: installing (first start only, a few minutes)");
    run(NPM, ["ci", "--omit=dev", "--no-audit", "--no-fund", "--loglevel=error"], BACKEND);
    if (!exists(MODULES)) fs.renameSync(path.join(BACKEND, "node_modules"), MODULES);
  }
  linkModules();
  if (!exists(path.join(SERVER, ".migrated"))) {
    run(medusaBin(), ["db:migrate"], SERVER, env);
    fs.writeFileSync(path.join(SERVER, ".migrated"), new Date().toISOString());
  }
  if (process.env.AUTO_SETUP !== "false" && !exists(path.join(SERVER, ".setup-done"))) {
    log("catalog not complete yet: loading it in the background");
    const child = spawn(process.execPath, [__filename, "setup"], { cwd: ROOT, stdio: ["ignore", "inherit", "inherit"], env: process.env });
    child.unref();
  }
  // The server, in this process. LiteSpeed needs listen() within seconds, and Medusa only listens
  // once it has connected to the database: open the port now, hand requests over when Medusa is ready.
  const http = require("node:http");
  let medusa = null;
  const waiting = [];
  const front = http.createServer((req, res) => {
    if (medusa) return medusa.emit("request", req, res);
    const timer = setTimeout(() => {
      const i = waiting.findIndex((w) => w.req === req);
      if (i >= 0) waiting.splice(i, 1);
      res.writeHead(503, { "Retry-After": "10", "Content-Type": "text/plain" }).end("Starting, try again in a few seconds.");
    }, 90000);
    waiting.push({ req, res, timer });
  });
  const listen = http.Server.prototype.listen;
  listen.call(front, Number(process.env.PORT) || 9000);
  http.Server.prototype.listen = function () {
    if (this === front) return listen.apply(this, arguments);
    medusa = this;
    http.Server.prototype.listen = listen;
    for (const w of waiting.splice(0)) {
      clearTimeout(w.timer);
      medusa.emit("request", w.req, w.res);
    }
    this.close = (cb) => front.close(cb);
    process.nextTick(() => this.emit("listening"));
    return this;
  };
  process.chdir(SERVER);
  patchAdminLoader();
  const start = require(path.join(MODULES, "@medusajs", "medusa", "dist", "commands", "start.js")).default;
  log("starting the server");
  return start({ port: Number(process.env.PORT) || 9000, directory: SERVER }).then(() => {
    clearInterval(tick);
    log(`server ready in ${Math.round((Date.now() - started) / 1000)}s, memory ${mb()}`);
  });
}

// ---------------------------------------------------------------- main
const actions = {
  website: { build: websiteBuild, start: websiteStart },
  backend: { build: backendBuild, start: backendStart, setup: () => setup(false) },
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
