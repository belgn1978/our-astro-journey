#!/usr/bin/env python3
"""Read-only preview server that marks every response as non-indexable."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import base64
import hmac
import os
import re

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
    def __init__(self, *handler_args, **handler_kwargs):
        self._range_response = None
        super().__init__(*handler_args, directory=str(Path(args.directory).resolve()), **handler_kwargs)

    def _authorize(self):
        if not credentials:
            return True
        expected = 'Basic ' + base64.b64encode(credentials.encode('utf-8')).decode('ascii')
        supplied = self.headers.get('Authorization', '')
        if hmac.compare_digest(supplied, expected):
            return True
        self.send_response(401)
        self.send_header('WWW-Authenticate', 'Basic realm="Our Astro Journey preview", charset="UTF-8"')
        self.end_headers()
        return False

    def do_GET(self):
        if self._authorize():
            super().do_GET()

    def do_HEAD(self):
        if self._authorize():
            super().do_HEAD()

    def send_head(self):
        range_header = self.headers.get('Range')
        if not range_header:
            return super().send_head()

        path = self.translate_path(self.path)
        if not path.lower().endswith('.mp4') or not os.path.isfile(path):
            return super().send_head()

        size = os.path.getsize(path)
        match = re.fullmatch(r'bytes=(\d*)-(\d*)', range_header.strip())
        if not match or size == 0:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None

        first, last = match.groups()
        if not first:
            suffix_length = int(last or '0')
            if suffix_length <= 0:
                first_byte, last_byte = size, size - 1
            else:
                first_byte, last_byte = max(0, size - suffix_length), size - 1
        else:
            first_byte = int(first)
            last_byte = int(last) if last else size - 1

        if first_byte >= size or last_byte < first_byte:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None

        last_byte = min(last_byte, size - 1)
        count = last_byte - first_byte + 1
        try:
            file = open(path, 'rb')
        except OSError:
            self.send_error(404, 'File not found')
            return None
        file.seek(first_byte)
        self._range_response = count
        self.send_response(206)
        self.send_header('Content-type', self.guess_type(path))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Range', f'bytes {first_byte}-{last_byte}/{size}')
        self.send_header('Content-Length', str(count))
        self.send_header('Last-Modified', self.date_time_string(os.path.getmtime(path)))
        self.end_headers()
        return file

    def copyfile(self, source, outputfile):
        if self._range_response is None:
            return super().copyfile(source, outputfile)
        remaining = self._range_response
        while remaining:
            chunk = source.read(min(64 * 1024, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)

    def end_headers(self):
        self.send_header('X-Robots-Tag', 'noindex, nofollow, noarchive')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

ThreadingHTTPServer((args.host, args.port), NoIndexHandler).serve_forever()
