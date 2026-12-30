"""Open PDF Studio on the loopback interface. Only the app file can be served."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

APP = Path(__file__).with_name("PDF-Studio-v0.98.html")
class LocalApp(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/" or self.headers.get("Host") != "127.0.0.1:%s" % self.server.server_port:
            self.send_error(404)
            return
        data = APP.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Permissions-Policy", "camera=(self), microphone=()")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 49287), LocalApp) as server:
        url = "http://127.0.0.1:%d/" % server.server_port
        print("PDF Studio is available only on this computer. Open", url, flush=True)
        print("Keep this window open. Press Ctrl+C when finished.", flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
