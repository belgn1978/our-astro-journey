#!/usr/bin/env python3
"""Read-only preview server that marks every response as non-indexable."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import base64
import hmac

parser = argparse.ArgumentParser()
parser.add_argument('--directory', default='dist')
parser.add_argument('--host', default='127.0.0.1')
parser.add_argument('--port', type=int, default=4173)
parser.add_argument('--basic-auth-file', help='Optional user:password file used to protect preview access.')
args = parser.parse_args()

credentials = None
if args.basic_auth_file:
    value = Path(args.basic_auth_file).read_text(encoding='utf-8').strip()
    if ':' not in value:
        parser.error('--basic-auth-file must contain user:password')
    credentials = value

handler = partial(SimpleHTTPRequestHandler, directory=str(Path(args.directory).resolve()))

class NoIndexHandler(handler.func):
    def do_GET(self):
        if credentials:
            expected = 'Basic ' + base64.b64encode(credentials.encode('utf-8')).decode('ascii')
            supplied = self.headers.get('Authorization', '')
            if not hmac.compare_digest(supplied, expected):
                self.send_response(401)
                self.send_header('WWW-Authenticate', 'Basic realm="Our Astro Journey preview", charset="UTF-8"')
                self.end_headers()
                return
        super().do_GET()

    def do_HEAD(self):
        if credentials:
            expected = 'Basic ' + base64.b64encode(credentials.encode('utf-8')).decode('ascii')
            supplied = self.headers.get('Authorization', '')
            if not hmac.compare_digest(supplied, expected):
                self.send_response(401)
                self.send_header('WWW-Authenticate', 'Basic realm="Our Astro Journey preview", charset="UTF-8"')
                self.end_headers()
                return
        super().do_HEAD()

    def end_headers(self):
        self.send_header('X-Robots-Tag', 'noindex, nofollow, noarchive')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

ThreadingHTTPServer((args.host, args.port), NoIndexHandler).serve_forever()
