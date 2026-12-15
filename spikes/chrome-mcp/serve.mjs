// Serves page.html on http://127.0.0.1:8765/ for the spike (loopback only).
// Spike-only helper: the real plugin server never opens a port.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const page = readFileSync(fileURLToPath(new URL("./page.html", import.meta.url)));
createServer((req, res) => {
  if (req.url === "/" || req.url === "/page.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(page);
  } else {
    res.writeHead(404);
    res.end();
  }
}).listen(8765, "127.0.0.1", () => console.log("Spike page: http://127.0.0.1:8765/  (Ctrl+C to stop)"));
