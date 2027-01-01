"""Read-only RC2 test server. No directory listings, uploads or access logs."""
import argparse
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import ip_address, ip_network
from pathlib import Path
from threading import Lock
from time import sleep
from urllib.parse import urlsplit
from zipfile import ZipFile

CANDIDATE = "4c13cab13c135de84974e9147a49b948fafa4eaf"
WEB_DIGEST = "f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c"
ROOT = "/syogi-story-trainer/"
ENTRY = ROOT + "?mode=learn&course=bogin"
MIME = {".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8",
        ".js":"text/javascript; charset=utf-8", ".wasm":"application/wasm", ".webp":"image/webp",
        ".txt":"text/plain; charset=utf-8", ".md":"text/plain; charset=utf-8", "":"text/plain; charset=utf-8"}


def payload(archive):
    if hashlib.sha256(archive.read_bytes()).hexdigest() != WEB_DIGEST:
        raise ValueError("Unexpected browser archive. Restore web.zip from the fixed RC2 kit.")
    with ZipFile(archive) as bundle:
        return {ROOT+f: bundle.read(f) for f in bundle.namelist()}


def app(files, measure=False, probe=False):
    # Faults are isolated on a separate QA origin. Only the first two
    # requests for the network weights are affected. The ZIP is unchanged.
    requests, lock = 0, Lock()

    class ReadOnly(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_HEAD(self):
            self.do_GET()

        def do_GET(self):
            nonlocal requests
            path = urlsplit(self.path).path
            if path == "/":
                self.send_response(302)
                self.send_header("Location", "/device.html" if measure else ENTRY)
                self.end_headers()
                return
            if path == ROOT:
                path += "index.html"
            if path not in files:
                self.send_error(404)
                return
            if probe and self.command == "GET" and path in (ROOT+"yaneuraou/nn.data.packed", ROOT+"yaneuraou/nn.data"):
                with lock:
                    requests += 1
                    attempt = requests
                if attempt <= 2:
                    sleep(15)
                if attempt == 1:
                    self.send_response(503)
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
            data = files[path]
            self.send_response(200)
            self.send_header("Content-Type", MIME.get(Path(path).suffix, "application/octet-stream"))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "SAMEORIGIN")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Bogin-Candidate", CANDIDATE)
            self.send_header("Cache-Control", "no-store" if probe or path == "/device.html" else "private, max-age=3600")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                try:
                    self.wfile.write(data)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    pass
    return ReadOnly


def serve():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=Path(__file__).with_name("web.zip"))
    parser.add_argument("--bind", default="127.0.0.1", help="Loopback or an explicit private IPv4 address")
    parser.add_argument("--port", type=int, help="8172 play, 8173 timing, 8175 availability test")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--measure", action="store_true", help="Isolated QA origin, do not use with participants")
    group.add_argument("--probe", action="store_true", help="Delay load for 15s, fail once, then delay retry for 15s")
    args = parser.parse_args()
    host = ip_address(args.bind)
    if host.version != 4 or not any(host in ip_network(n) for n in ("127.0.0.0/8","192.168.0.0/16","172.16.0.0/12","10.0.0.0/8")):
        parser.error("Use 127.0.0.1 or a specific private LAN address.")
    default = 8173 if args.measure else 8175 if args.probe else 8172
    port = args.port if args.port is not None else default
    if port in (8172, 8173, 8174, 8175) and port != default:
        parser.error("Keep each QA mode and the baseline on a separate origin.")
    files = payload(args.archive)
    if args.measure:
        files["/device.html"] = Path(__file__).with_name("bogin-device-timer.html").read_bytes()
    with ThreadingHTTPServer((str(host), port), app(files, args.measure, args.probe)) as server:
        url = "http://"+str(host)+":"+str(server.server_port)+("/device.html" if args.measure else ENTRY)
        print("RC2.1", CANDIDATE, "\n"+url, "\nCtrl+C to stop", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    serve()
