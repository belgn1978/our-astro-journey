#!/usr/bin/env python3
"""Read-only preview server that marks every response as non-indexable."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse

parser = argparse.ArgumentParser()
parser.add_argument('--directory', default='dist')
parser.add_argument('--host', default='127.0.0.1')
parser.add_argument('--port', type=int, default=4173)
args = parser.parse_args()

handler = partial(SimpleHTTPRequestHandler, directory=str(Path(args.directory).resolve()))

class NoIndexHandler(handler.func):
    def end_headers(self):
        self.send_header('X-Robots-Tag', 'noindex, nofollow, noarchive')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

ThreadingHTTPServer((args.host, args.port), NoIndexHandler).serve_forever()
