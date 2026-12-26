"""Compare Linux browser process trees on disposable profiles. Python 3.10+."""
import argparse
from collections import Counter
from contextlib import ExitStack, contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
from statistics import median
import subprocess
import tempfile
import threading
import time


def memory(root):
    """Sum proportional set sizes. Never silently substitute parent RSS."""
    children = {}
    for status in Path("/proc").glob("[0-9]*/status"):
        try:
            parent = next(line for line in status.read_text().splitlines() if line.startswith("PPid:"))
            children.setdefault(int(parent.split()[1]), []).append(int(status.parent.name))
        except (FileNotFoundError, ProcessLookupError, StopIteration):
            pass
    todo, names, sizes = [root], Counter(), Counter()
    while todo:
        pid = todo.pop()
        todo.extend(children.get(pid, ()))
        proc = Path("/proc") / str(pid)
        try:
            name = (proc / "comm").read_text().strip()
            lines = (proc / "smaps_rollup").read_text().splitlines()
        except (FileNotFoundError, ProcessLookupError):
            if pid == root:
                raise
            continue
        sizes[name] += int(next(line for line in lines if line.startswith("Pss:")).split()[1])
        names[name] += 1
    if len(names) < 2:
        raise RuntimeError("No browser children found")
    return round(sum(sizes.values()) / 1024, 1), names, {k: round(v / 1024, 1) for k, v in sizes.items()}


class Page(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/ready/"):
            self.server.ready.add(self.path)
            self.send_response(204)
            self.end_headers()
            return
        if not self.path.startswith("/page/"):
            self.send_error(404)
            return
        # A short reading list, without external resources or artificial heaps.
        body = ("<!doctype html><title>Library</title><style>main{max-width:60ch;margin:auto}"
                "article{padding:12px;border-bottom:1px solid #ddd}</style><main>" +
                "".join(f"<article><h2>Entry {n}</h2><p>A sample paragraph.</p></article>"
                        for n in range(200)) +
                "</main><script>onload=()=>fetch('/ready/'+location.pathname.slice(6))</script>")
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, *args):
        pass


def extensions(profile):
    addons = json.loads((profile / "extensions.json").read_text())["addons"]
    return sorted((a["id"], a["version"]) for a in addons
                  if a["location"] == "app-profile" and a["active"] and a.get("signedState", 0) >= 2)


def environment(home):
    # Keep background services, caches and crash reports away from real profiles.
    return dict(os.environ, HOME=str(home), XDG_DATA_HOME=str(home / "data"),
                XDG_CONFIG_HOME=str(home / "config"), XDG_CACHE_HOME=str(home / "cache"))


def setup(root, args):
    cases = {}
    for label, launcher in [("Crust", args.crust), ("Previous", args.previous)]:
        if not launcher:
            continue
        base = root / label / "crust-browser"
        subprocess.run([launcher.resolve(), "--setup-only", "--extensions", "both"],
                       env=dict(os.environ, XDG_DATA_HOME=str(base.parent)), check=True)
        cases[label] = base / "runtime", base / "profiles/personal"
    for label in (["Firefox", "Firefox-bare"] if args.bare else ["Firefox"]):
        runtime = root / label / "runtime"
        shutil.copytree(args.firefox.resolve(), runtime, symlinks=True)
        if label == "Firefox":
            shutil.copytree(cases["Crust"][0] / "distribution/extensions",
                            runtime / "distribution/extensions")
        cases[label] = runtime, root / label / "profile"
    engine, addons = None, None
    for label, (runtime, profile) in cases.items():
        binary = runtime / "firefox"
        build = (runtime / "application.ini").read_bytes()
        if engine is not None and engine != build:
            raise ValueError("Use the exact same ESR build for all cases")
        engine = build
        profile.mkdir(exist_ok=True)
        (profile / "user.js").write_text(
            'user_pref("browser.shell.checkDefaultBrowser", false);\n'
            'user_pref("browser.aboutwelcome.enabled", false);\n'
            'user_pref("browser.startup.homepage_override.mstone", "ignore");\n')
        subprocess.run([binary, "--headless", "--no-remote", "--profile", profile,
                        "--screenshot", root / "warm.png", "about:blank"],
                       check=True, timeout=120, env=environment(runtime.parent),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        installed = extensions(profile)
        if label != "Firefox-bare":
            if len(installed) != 2 or (addons is not None and installed != addons):
                raise ValueError(f"Extension mismatch in {label}: {installed}")
            addons = installed
        elif installed:
            raise ValueError("Use an unmodified Mozilla Firefox distribution")
        print(label, installed, flush=True)
    return cases


@contextmanager
def launch(root, case, label, hosts):
    runtime, profile = case
    with tempfile.TemporaryDirectory(dir=root) as temp:
        copy = Path(temp) / "profile"
        shutil.copytree(profile, copy, symlinks=True)
        urls = [f"http://{host}:{port}/page/{label}/{n}" for host, port in hosts for n in range(3)]
        app = subprocess.Popen([runtime / "firefox", "--headless", "--no-remote", "--profile",
                                copy, *(urls or ["about:home"])],
                               env=environment(Path(temp)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            yield app
        finally:
            app.terminate()
            app.wait(timeout=25)


def sample(app, label, phase):
    if app.poll() is not None:
        raise RuntimeError(f"{label} exited early")
    mib, names, sizes = memory(app.pid)
    print(json.dumps(dict(label=label, phase=phase, pss_mib=mib, processes=names, by_name_mib=sizes)), flush=True)
    return mib


def measure(root, cases, servers, phase):
    hosts = [server.server_address for server in servers]
    for server in servers:
        server.ready.clear()
    with ExitStack() as stack:
        apps = {key: stack.enter_context(launch(root, value, key, hosts))
                for key, value in cases.items()}
        deadline = time.monotonic() + 90
        while any(len(s.ready) != len(apps) * 3 for s in servers):
            if time.monotonic() > deadline:
                raise RuntimeError("Not all test tabs loaded")
            time.sleep(0.5)
        start = time.monotonic()
        print(f"{phase}: {len(hosts) * 3 or 1} pages per browser ready", flush=True)
        # Give extensions time to initialize. At two minutes the automatic
        # timer has not fired. The final sample includes a full polling cycle.
        for mark in ([30, 120, 405] if phase == "idle" else [30, 120]):
            time.sleep(max(0, start + mark - time.monotonic()))
            values = {key: [] for key in apps}
            for i in range(3):
                if i:
                    time.sleep(3)
                for key, app in apps.items():
                    values[key].append(sample(app, key, f"{phase}-{mark}"))
            print("Median MiB", mark, {k: median(v) for k, v in values.items()}, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--firefox", required=True, type=Path, help="extracted official ESR directory")
    parser.add_argument("--crust", required=True, type=Path, help="Crust launcher")
    parser.add_argument("--previous", type=Path, help="optional previous launcher")
    parser.add_argument("--bare", action="store_true", help="also test Firefox without add-ons")
    parser.add_argument("--phase", choices=["idle", "home", "tabs", "suite"], default="tabs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
        root = Path(tmp)
        cases = setup(root, args)
        servers = []
        if args.phase == "suite":
            measure(root, cases, [], "home")
        if args.phase != "home":
            for i in range(1, 5):
                srv = ThreadingHTTPServer((f"127.0.0.{i}", 0), Page)
                srv.ready = set()
                stack.callback(srv.server_close)
                threading.Thread(target=srv.serve_forever, daemon=True).start()
                stack.callback(srv.shutdown)
                servers.append(srv)
        measure(root, cases, servers, "idle" if args.phase == "suite" else args.phase)


if __name__ == "__main__":
    main()
