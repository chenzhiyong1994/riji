const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../app/src/main/assets");
function createServer(movekit = false) {
  // Developer evaluation only. The ordinary preview and packaged HTML stay offline.
  const preview = movekit && `(${fs.readFileSync(
    path.join(__dirname, "movekit-preview.js"),
    "utf8",
  )})(${JSON.stringify(require("./movekit-matches.json"))});`;
  return http.createServer((req, res) => {
    let file;
    try {
      file = path.resolve(
        root,
        "." +
          decodeURIComponent(
            req.url.split("?")[0] === "/"
              ? "/index.html"
              : req.url.split("?")[0],
          ),
      );
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    // Serve the exact registered WebP bytes as a same-origin script for the
    // desktop preview. The packaged apps provide NativeStore.motionData.
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (preview && relative === "movekit-preview.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      return res.end(preview);
    }
    if (/^animations\/[0-9]{2,3}-[a-z0-9_-]+\/animation\.webp\.frames\.js$/.test(relative)) {
      const source = relative.slice(0, -".frames.js".length);
      fs.readFile(path.join(root, source), (err, data) => {
        if (err || data.length > 2 * 1024 * 1024) return res.writeHead(404).end();
        res.writeHead(200, {
          "Content-Type": "application/javascript",
          "Cross-Origin-Resource-Policy": "same-origin",
          "X-Content-Type-Options": "nosniff",
        });
        res.end(`window.RijiMotion.receive(${JSON.stringify(source)},"${data.toString("base64")}");`);
      });
      return;
    }
    const type =
      {
        ".html": "text/html",
        ".js": "application/javascript",
        ".css": "text/css",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".png": "image/png",
        ".svg": "image/svg+xml",
      }[path.extname(file)] || "application/octet-stream";
    fs.readFile(file, (err, data) => {
      if (err) res.writeHead(404).end();
      else {
        res.setHeader("Content-Type", type);
        if (preview && relative === "index.html") {
          res.setHeader("Referrer-Policy", "no-referrer");
          data = data.toString("utf8")
            .replace("default-src 'self';", "default-src 'self'; media-src https://previews.movekit.com;")
            .replace("</body>", '<script src="/movekit-preview.js"></script></body>');
        }
        res.end(data);
      }
    });
  });
}

module.exports = createServer;
if (require.main === module) {
  const movekit = process.argv.includes("--movekit");
  const port = movekit ? 8767 : Number(process.env.RIJI_PORT || 8766);
  createServer(movekit).listen(port, "127.0.0.1", () => {
    if (movekit) console.log("MoveKit 开发预览 http://127.0.0.1:8767/");
  });
}
