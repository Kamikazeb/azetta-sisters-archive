// Serves the static introduction page in ./public (no dependencies).
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".css": "text/css", ".js": "text/javascript" };

http
  .createServer((req, res) => {
    let p = decodeURIComponent((req.url || "/").split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT)) return res.writeHead(400).end();
    fs.readFile(file, (err, data) => {
      if (err) {
        // Any unknown address shows the page itself.
        return fs.readFile(path.join(ROOT, "index.html"), (e, html) => {
          res.writeHead(e ? 500 : 200, { "Content-Type": TYPES[".html"] }).end(html);
        });
      }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "public, max-age=3600" }).end(data);
    });
  })
  .listen(process.env.PORT || 3000);
