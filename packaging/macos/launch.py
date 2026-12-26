"""Run the packaged Mac launcher and its browser in a disposable home."""
from pathlib import Path
import errno
import os
import subprocess
import sys

work = Path(sys.argv[1]).resolve()
launcher = work / "Crust.app/Contents/MacOS/Crust"
home = work / "Test User"
home.mkdir(mode=0o700)
env = dict(os.environ, HOME=str(home))


def run_launcher(option):
    # Supply a terminal for progress and errors so the launcher does not
    # wait for someone to dismiss an AppleScript dialog on the runner.
    reader, writer = os.openpty()
    with os.fdopen(reader, "rb", buffering=0) as console:
        with os.fdopen(writer, "wb") as terminal:
            child = subprocess.Popen([launcher, option], env=env, stderr=terminal)
        with child:
            last = b""
            while True:
                try:
                    data = console.read(4096)
                except OSError as exc:
                    if exc.errno == errno.EIO:
                        break
                    raise
                if not data:
                    break
                last = (last + data)[-1500:]
            if child.wait():
                sys.exit(last.decode(errors="replace") or "Launcher failed")


run_launcher("--setup-only")
root = home / "Library/Application Support/Crust"
profiles = list(root.glob("*/profiles/personal"))
if len(profiles) != 1:
    sys.exit("Expected one new profile")
profile = profiles[0]
runtime = profile.parents[1] / "runtime/Firefox.app/Contents"
if not (runtime / "Resources/crust.cfg").is_file() or not (profile / ".crust-profile").is_file():
    sys.exit("Missing Crust configuration")
page = work / "test.html"
page.write_text("<!doctype html><title>Crust</title><h1>First run</h1>")
png = work / "test.png"
subprocess.run([runtime / "MacOS/firefox", "--headless", "--profile", profile,
                "--screenshot", png, page.as_uri()], check=True, timeout=120, env=env)
if not png.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
    sys.exit("Missing screenshot")
run_launcher("--check")
print(f"Packaged {profile.parents[1].name} browser rendered a page and loaded both extensions.")
