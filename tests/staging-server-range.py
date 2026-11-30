#!/usr/bin/env python3
"""Verify protected, noindex byte-range media responses from the staging server."""
import base64
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='oaj-range-test-') as temporary:
    directory = Path(temporary)
    media = bytes(range(256)) * 512
    (directory / 'clip.mp4').write_bytes(media)
    (directory / 'index.html').write_text('<!doctype html><title>Correct preview root</title>', encoding='utf-8')
    auth_file = directory / 'auth.txt'
    credentials = 'review:only-for-this-test'
    auth_file.write_text(credentials, encoding='utf-8')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    process = subprocess.Popen(
        [sys.executable, str(root / 'scripts/staging-server.py'),
         '--directory', str(directory), '--host', '127.0.0.1', '--port', str(port),
         '--basic-auth-file', str(auth_file)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(50):
            try:
                with socket.create_connection(('127.0.0.1', port), timeout=0.2):
                    break
            except OSError:
                time.sleep(0.1)
        else:
            raise AssertionError('Staging server did not start')

        try:
            urllib.request.urlopen(base + '/clip.mp4', timeout=2)
            raise AssertionError('Unauthenticated request was not rejected')
        except urllib.error.HTTPError as error:
            assert error.code == 401, f'Expected 401, got {error.code}'

        authorization = 'Basic ' + base64.b64encode(credentials.encode()).decode()
        root_request = urllib.request.Request(base + '/', headers={'Authorization': authorization})
        with urllib.request.urlopen(root_request, timeout=2) as response:
            assert response.status == 200
            assert response.read().decode() == '<!doctype html><title>Correct preview root</title>'

        request = urllib.request.Request(
            base + '/clip.mp4', headers={'Authorization': authorization, 'Range': 'bytes=10-29'},
        )
        with urllib.request.urlopen(request, timeout=2) as response:
            assert response.status == 206, f'Expected 206, got {response.status}'
            assert response.headers.get('Content-Range') == f'bytes 10-29/{len(media)}'
            assert response.headers.get('Accept-Ranges') == 'bytes'
            assert response.headers.get('Content-Length') == '20'
            assert response.headers.get('X-Robots-Tag') == 'noindex, nofollow, noarchive'
            assert response.headers.get('Cache-Control') == 'no-store'
            assert response.read() == media[10:30]

        suffix = urllib.request.Request(
            base + '/clip.mp4', headers={'Authorization': authorization, 'Range': 'bytes=-5'},
        )
        with urllib.request.urlopen(suffix, timeout=2) as response:
            assert response.status == 206
            assert response.read() == media[-5:]

        invalid = urllib.request.Request(
            base + '/clip.mp4', headers={'Authorization': authorization, 'Range': f'bytes={len(media)}-'},
        )
        try:
            urllib.request.urlopen(invalid, timeout=2)
            raise AssertionError('Out-of-range request was not rejected')
        except urllib.error.HTTPError as error:
            assert error.code == 416, f'Expected 416, got {error.code}'
            assert error.headers.get('Content-Range') == f'bytes */{len(media)}'

        print('PASS: staging preview serves the configured preview directory, enforces Basic Auth, marks responses noindex/no-store and returns valid 206/416 media ranges.')
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
