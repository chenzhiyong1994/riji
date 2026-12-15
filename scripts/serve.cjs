const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../app/src/main/assets");
const port = Number(process.env.RIJI_PORT || 8766);
http
  .createServer((req, res) => {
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
    if (/^animations\/[0-9]{2}-[a-z0-9_-]+\/animation\.webp\.frames\.js$/.test(relative)) {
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
        res.end(data);
      }
    });
  })
  .listen(port, "127.0.0.1");
