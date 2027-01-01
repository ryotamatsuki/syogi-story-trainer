"""Serve the archived public baseline for the matched operation observations only."""
import argparse
from pathlib import Path
from http.server import ThreadingHTTPServer
from ipaddress import ip_address, ip_network
from hashlib import sha256
import json
import serve


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8174)
    args = parser.parse_args()
    host = ip_address(args.bind)
    if host.version != 4 or not any(host in ip_network(n) for n in ("127.0.0.0/8","192.168.0.0/16","172.16.0.0/12","10.0.0.0/8")):
        parser.error("Use 127.0.0.1 or a specific private LAN address.")
    if args.port in (8172, 8173, 8175):
        parser.error("Port reserved for the candidate or the operator tools")
    folder = Path(__file__).resolve().parent
    manifest = json.loads((folder/"control.json").read_text(encoding="utf-8"))
    serve.CANDIDATE = "27d2e852d37e946dd34ce739948cc1c09f54d5ea"
    if manifest["commit"] != serve.CANDIDATE:
        parser.error("Wrong baseline")
    serve.WEB_DIGEST = manifest["sha256"]
    files = serve.payload(folder/"control.zip")
    if {k.removeprefix(serve.ROOT):sha256(data).hexdigest() for k,data in files.items()} != manifest["files"]:
        parser.error("Check control.zip")
    with ThreadingHTTPServer((str(host), args.port), serve.app(files)) as server:
        print("Public control", serve.CANDIDATE, "\nhttp://"+str(host)+":"+str(server.server_port)+serve.ENTRY,
              "\nCtrl+C to stop", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
