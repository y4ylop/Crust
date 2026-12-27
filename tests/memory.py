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
    return dict(os.environ, HOME=str(home), MOZ_CRASHREPORTER_DISABLE="1",
                XDG_DATA_HOME=str(home / "data"),
                XDG_CONFIG_HOME=str(home / "config"), XDG_CACHE_HOME=str(home / "cache"))


def locations(root, previous, bare):
    cases = {}
    for label in (["Crust", "Previous"] if previous else ["Crust"]):
        base = root / label / "crust-browser"
        cases[label] = base / "runtime", base / "profiles/personal"
    for label in (["Firefox", "Firefox-bare"] if bare else ["Firefox"]):
        cases[label] = root / label / "runtime", root / label / "profile"
    return cases


def setup(root, args):
    cases = locations(root, args.previous, args.bare)
    for label, launcher in [("Crust", args.crust), ("Previous", args.previous)]:
        if launcher:
            subprocess.run([launcher.resolve(), "--setup-only", "--extensions", "both"],
                           env=environment(root / label) | {"XDG_DATA_HOME": str(root / label)},
                           check=True)
    for label in ("Firefox", "Firefox-bare"):
        if label in cases:
            shutil.copytree(args.firefox.resolve(), cases[label][0], symlinks=True)
    shutil.copytree(cases["Crust"][0] / "distribution/extensions",
                    cases["Firefox"][0] / "distribution/extensions")
    for runtime, profile in cases.values():
        binary = runtime / "firefox"
        profile.mkdir(exist_ok=True)
        (profile / "user.js").write_text(
            'user_pref("datareporting.healthreport.uploadEnabled", false);\n'
            'user_pref("datareporting.policy.dataSubmissionEnabled", false);\n'
            'user_pref("toolkit.telemetry.enabled", false);\n'
            'user_pref("browser.shell.checkDefaultBrowser", false);\n'
            'user_pref("browser.aboutwelcome.enabled", false);\n'
            'user_pref("browser.startup.homepage_override.mstone", "ignore");\n')
        subprocess.run([binary, "--headless", "--no-remote", "--profile", profile,
                        "--screenshot", root / "warm.png", "about:blank"],
                       check=True, timeout=120, env=environment(runtime.parent),
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return cases


def verify(cases):
    required = {"uBlock0@raymondhill.net", "{446900e4-71c2-419f-a6a7-df9c091e268b}"}
    engine, addons = None, None
    for label, (runtime, profile) in cases.items():
        build = (runtime / "application.ini").read_bytes()
        if engine is not None and engine != build:
            raise ValueError("Use the exact same ESR build for all cases")
        engine = build
        installed = extensions(profile)
        if label != "Firefox-bare":
            if {a[0] for a in installed} != required or (addons is not None and installed != addons):
                raise ValueError(f"Extension mismatch in {label}: {installed}")
            addons = installed
        elif installed:
            raise ValueError("Use an unmodified Mozilla Firefox distribution")
        print(label, installed, flush=True)


def prepared(root):
    # Only read fixed locations in a disposable test directory we created.
    labels = (root / "memory-cases.txt").read_text().splitlines()
    cases = locations(root, "Previous" in labels, "Firefox-bare" in labels)
    if list(cases) != labels:
        raise ValueError("Invalid benchmark directory")
    return cases


@contextmanager
def launch(root, case, label, hosts, per_site=3):
    runtime, profile = case
    with tempfile.TemporaryDirectory(dir=root) as temp:
        copy = Path(temp) / "profile"
        shutil.copytree(profile, copy, symlinks=True)
        urls = [f"http://{host}:{port}/page/{label}/{n}" for host, port in hosts for n in range(per_site)]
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


def measure(root, cases, servers, phase, *, repeat=None):
    hosts = [server.server_address for server in servers]
    per_site = 1 if phase == "single" else 3
    for server in servers:
        server.ready.clear()
    with ExitStack() as stack:
        apps = {key: stack.enter_context(launch(root, value, key, hosts, per_site))
                for key, value in cases.items()}
        deadline = time.monotonic() + 90
        while any(len(s.ready) != len(apps) * per_site for s in servers):
            if time.monotonic() > deadline:
                raise RuntimeError("Not all test tabs loaded")
            time.sleep(0.5)
        start = time.monotonic()
        label = phase if repeat is None else f"{phase}-{repeat}"
        print(f"{label}: {len(hosts) * per_site or 1} pages per browser ready", flush=True)
        # Give extensions time to initialize. At two minutes the automatic
        # timer has not fired. The final sample includes a full polling cycle.
        marks = [30, 120, 405] if phase == "idle" else [30, 120]
        if repeat is not None:
            marks.insert(0, 10)
        for mark in marks:
            time.sleep(max(0, start + mark - time.monotonic()))
            values = {key: [] for key in apps}
            for i in range(3):
                if i:
                    time.sleep(3)
                for key, app in apps.items():
                    values[key].append(sample(app, key, f"{label}-{mark}"))
            print("Median MiB", mark, {k: median(v) for k, v in values.items()}, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--firefox", type=Path, help="extracted official ESR directory")
    parser.add_argument("--crust", type=Path, help="Crust launcher")
    parser.add_argument("--previous", type=Path, help="optional previous launcher")
    parser.add_argument("--bare", action="store_true", help="also test Firefox without add-ons")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--prepare", type=Path, help="set up fresh profiles in a new directory and exit")
    mode.add_argument("--prepared", type=Path, help="measure a trusted --prepare directory without setup")
    parser.add_argument("--phase", choices=["idle", "home", "tabs", "suite", "single", "startup"], default="tabs")
    args = parser.parse_args()
    if args.prepared:
        if args.crust or args.firefox or args.previous or args.bare:
            parser.error("Select browsers at preparation time")
    elif not args.crust or not args.firefox:
        parser.error("Setup requires --crust and --firefox")
    if args.prepare:
        root = args.prepare.resolve()
        root.mkdir(mode=0o700)
        cases = setup(root, args)
        verify(cases)
        (root / "memory-cases.txt").write_text("\n".join(cases) + "\n")
        return
    with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
        root = Path(tmp)
        cases = prepared(args.prepared.resolve()) if args.prepared else setup(root, args)
        verify(cases)
        servers = []
        if args.phase == "suite":
            measure(root, cases, [], "home")
        if args.phase != "home":
            sites = 1 if args.phase in ("single", "startup") else 4
            for i in range(1, sites + 1):
                srv = ThreadingHTTPServer((f"127.0.0.{i}", 0), Page)
                srv.ready = set()
                stack.callback(srv.server_close)
                threading.Thread(target=srv.serve_forever, daemon=True).start()
                stack.callback(srv.shutdown)
                servers.append(srv)
        if args.phase == "startup":
            order = list(cases)
            for trial in range(1, 4):
                # Rotate the launch order so one build does not always go first.
                group = {key: cases[key] for key in order}
                measure(root, group, [], "home", repeat=trial)
                measure(root, group, servers, "single", repeat=trial)
                order = order[1:] + order[:1]
        else:
            measure(root, cases, servers, "idle" if args.phase == "suite" else args.phase)


if __name__ == "__main__":
    main()
