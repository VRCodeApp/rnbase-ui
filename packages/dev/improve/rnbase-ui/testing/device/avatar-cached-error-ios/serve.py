"""Serve a cacheable corrupt image once, then a valid PNG for the same URL."""
import json
import struct
import zlib
from collections import Counter
from http.server import BaseHTTPRequestHandler, HTTPServer


def chunk(tag, payload):
    return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload))


PNG = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", 1, 1, 8, 2, 0, 0, 0))
       + chunk(b"IDAT", zlib.compress(b"\x00\x43\x5b\x7f")) + chunk(b"IEND", b""))
requests = Counter()


class Images(BaseHTTPRequestHandler):
    def do_GET(self):
        requests[self.path] += 1
        corrupt = requests[self.path] == 1 and self.path.endswith("/avatar.png")
        body = b"Not a PNG: cached decode failure" if corrupt else PNG
        self.send_response(200)
        self.send_header("Cache-Control", "public, max-age=3600")
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        print(json.dumps({"path": self.path, "ordinal": requests[self.path], "corrupt": corrupt}), flush=True)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 18944), Images).serve_forever()
