#!/usr/bin/env python3
"""Serve this self-contained demo locally. No external Python packages required."""
import argparse
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import threading
import webbrowser

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='G1 Motion Room 本地预览')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    handler = partial(SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parent))
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), handler)
    except OSError as exc:
        raise SystemExit(f'端口 {args.port} 无法使用，请增加 --port 8766：{exc}')
    url = f'http://127.0.0.1:{args.port}/'
    print(f'G1 交互演示：{url}\n按 Ctrl+C 关闭服务。', flush=True)
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
