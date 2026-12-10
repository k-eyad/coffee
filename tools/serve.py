#!/usr/bin/env python3
"""Local dev server for Coffee: like `python3 -m http.server`, but it tells the browser not to cache,
so an edited file shows up on the next reload. Standard library only.

Usage: python3 tools/serve.py [port]    (default 8000, http://localhost:8000)

The service worker still serves its own cache: after editing, bump the version or unregister the
worker (DevTools → Application → Service workers) before reloading.
"""
import functools
import http.server
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".webmanifest": "application/manifest+json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Coffee dev server: http://localhost:{port}")
        server.serve_forever()


if __name__ == "__main__":
    main()
