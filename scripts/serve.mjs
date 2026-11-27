import { createServer } from "node:http";
import { open, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";

const directory = resolve(process.argv[2] || "dist");
const portIndex = process.argv.indexOf("--port");
const port = Number(portIndex >= 0 ? process.argv[portIndex + 1] : process.env.PORT || 3000);
const baseArgument = process.argv.find((argument) => argument.startsWith("--base="));
const base = baseArgument ? baseArgument.slice("--base=".length).replace(/\/$/, "") : "";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".webmanifest": "application/manifest+json",
};

createServer(async (request, response) => {
  let file;
  try {
    const url = new URL(request.url, "http://localhost");
    if (base && url.pathname === "/") {
      response.writeHead(302, { Location: base + "/" }).end();
      return;
    }
    if (base && url.pathname !== base && !url.pathname.startsWith(base + "/")) {
      response.writeHead(404).end();
      return;
    }
    const pathname = base ? url.pathname.slice(base.length) || "/" : url.pathname;
    let path = resolve(directory, "." + decodeURIComponent(pathname));
    if (path !== directory && !path.startsWith(directory + sep)) {
      response.writeHead(403).end();
      return;
    }

    if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
    file = await open(path, "r");
    const { size } = await file.stat();
    response.writeHead(200, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
      "Content-Length": size,
      "Cache-Control": "no-cache",
    });
    if (request.method === "HEAD") {
      response.end();
      await file.close();
      return;
    }
    await pipeline(file.createReadStream(), response);
  } catch (error) {
    if (file) await file.close().catch(() => {});
    if (!response.headersSent) response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    else response.destroy();
  }
}).listen(port, "0.0.0.0", () => {
  console.log("Serving " + directory + " on port " + port);
});
