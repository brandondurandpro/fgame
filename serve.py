#!/usr/bin/env python3
"""Local static server for the three games:  python3 serve.py  then open http://localhost:8000"""
import http.server, os, sys, functools

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream'}
    def log_message(self, *a):
        pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    root = os.path.dirname(os.path.abspath(__file__))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=root))
    print(f'Accueil des jeux : http://localhost:{port}  (Ctrl+C pour arrêter)')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
