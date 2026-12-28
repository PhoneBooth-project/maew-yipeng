"""Local server. Only the game and its runtime assets are exposed."""
import functools
import gzip
import http.client
import json
import mimetypes
import os
import re
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent.parent
PLACES = ("ping", "thaphae", "street", "chediluang", "doisuthep", "sea")
# What the game fetches while somebody already plays, when it is needed: not on the list of the loading bar.
LATER = {"city/airport.json", "city/satellite.jpg", "city/satellite-west.jpg", "city/satellite.json", "city/lanna/lanna.glb", "city/scans/phra-singh.glb", "city/scans/chiang-man.glb",
         "zones/kings/kings.glb"}
ALLOWED = {
    "game/index.html", "game/style.css", "game/bundle.js", "game/texts.th.json", "game/app.json", "game/icon.png",
    "world.json", "city/city.json", "city/hill.json", "city/hill.bin",
    "city/buildings.bin", "city/coast.json", "city/engine.wasm", "city/oldtown.json", "city/roofs.bin", "city/green.bin", "city/woods.bin", "city/shops.json", "city/temples.json", "city/lanna/lanna.json",
    "city/signs/signs.json", "city/signs/shops.webp", "city/signs/streets.webp", "city/facades/colour.webp", "city/facades/light.webp", "city/facades/colour-half.webp", "city/facades/light-half.webp", "city/facades/mask-half.webp", "city/facades/depth-half.webp", "city/facades/parts.glb",
    "city/places.json", "city/paths.json", "lib/look.json", "city/maplabels.json",
    "city/NOTICE.md", "city/LICENSE", "city/licenses/ODbL-1.0.txt", "city/licenses/CDLA-Permissive-2.0.txt", "city/licenses/Apache-2.0.txt", "city/licenses/CC0-1.0.txt", "lib/fonts/OFL.txt",
    *LATER,
    "lib/fonts/Kanit-SemiBold.ttf", "lib/fonts/Srisakdi-Bold.ttf",
    "kitten/kitten.glb", "postcards/cards.th.json",
    *(f"people/{who}/{who}.glb" for who in ("yaisai", "yaisri")),
    *(f"game/faces/{who}.webp" for who in ("cat", "sai", "sri")),
    *(f"zones/{zone}/zone.json" for zone in PLACES),
    *(f"zones/{zone}/{zone}.glb" for zone in PLACES),
    *(f"postcards/{zone}-{n}{size}.webp"
      for zone in PLACES for n in range(1, 4) for size in ("", "-s")),
}


def start_files():
    """What the game reads before it can start, with sizes: the loading bar counts against this list."""
    skip = (".webp", ".ttf", ".css", ".html", ".js", ".png", "app.json")
    return {name: (ROOT / name).stat().st_size for name in sorted(ALLOWED - LATER) if not name.endswith(skip) and (ROOT / name).is_file()}


@functools.lru_cache(maxsize=96)
def compressed(path, modified):
    return gzip.compress(path.read_bytes(), compresslevel=2)


build_lock = threading.Lock()


def browser_bundle():
    game = ROOT / "game"
    bundle = game / "dist" / "main.js"
    sources = [*game.glob("*.js"), game / "airport-site.json", ROOT / "net/wire.js", *(ROOT / "city/src").glob("*.js"),
               ROOT / "zones/doisuthep/site.json", *(ROOT / "kitten").glob("*.js"), *(ROOT / "people").glob("*/gait.json"), game / "bun.lock"]
    with build_lock:
        if not bundle.exists() or any(p.stat().st_mtime_ns > bundle.stat().st_mtime_ns for p in sources):
            subprocess.run(["bun", "build", "main.js", "--target=browser", "--outdir", "dist"],
                           cwd=game, check=True, env={**os.environ, "NODE_PATH": str(game / "node_modules")})
    return bundle


def online_ready(test):
    # Only the two local game ports, never an address from the request.
    server = http.client.HTTPConnection("127.0.0.1", 8858 if test else 8856, timeout=.4)
    try:
        server.request("GET", "/health")
        return server.getresponse().status == 200
    except (OSError, http.client.HTTPException):
        return False
    finally:
        server.close()


class LocalGame(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 15

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Vary", "Accept-Encoding")
        host = self.headers.get("Host", "")
        sockets = "ws://127.0.0.1:8856 ws://127.0.0.1:8858" if host.startswith(("127.0.0.1:", "localhost:", "[::1]:")) else ""
        if re.fullmatch(r"[a-zA-Z0-9.-]+(?::[0-9]+)?", host):
            sockets += f" wss://{host} ws://{host}"
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: " + sockets)
        super().end_headers()

    def do_HEAD(self):
        self.do_GET(head=True)

    def do_GET(self, head=False):
        name = unquote(urlsplit(self.path).path).lstrip("/") or "game/index.html"
        if name in ("game/files.json", "game/online.json"):
            data = start_files() if name == "game/files.json" else {"ready": online_ready(urlsplit(self.path).query == "test")}
            body = json.dumps(data).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return None if head else self.wfile.write(body)
        if name not in ALLOWED:
            return self.send_error(404)
        path = browser_bundle() if name == "game/bundle.js" else (ROOT / name).resolve()
        if ROOT not in path.parents or not path.is_file():
            return self.send_error(404)
        stat = path.stat()
        tag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
        if self.headers.get("If-None-Match") == tag:
            self.send_response(304)
            self.end_headers()
            return
        use_gzip = "gzip" in self.headers.get("Accept-Encoding", "") and stat.st_size > 512
        body = compressed(path, stat.st_mtime_ns) if use_gzip else path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path)[0] or "application/octet-stream")
        self.send_header("ETag", tag)
        self.send_header("Content-Length", str(len(body)))
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        if not head:
            self.wfile.write(body)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PORT", "8851"))), LocalGame).serve_forever()
