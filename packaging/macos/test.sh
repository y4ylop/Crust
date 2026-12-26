#!/usr/bin/env bash
# Exercise a release archive with Apple's tools, then run a disposable
# first launch of the same source. No existing profile or credentials needed.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(uname -s) == Darwin ]] || { echo 'Run this check on macOS.' >&2; exit 1; }
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml)
archive="Crust-$version-macOS-Universal.zip"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
/usr/bin/sw_vers
uname -m
(
    cd "packages/$version"
    shasum -a 256 -c SHA256SUMS
    /usr/bin/ditto -x -k "$archive" "$work"
)
app="$work/Crust.app"
/usr/bin/plutil -lint "$app/Contents/Info.plist"
/usr/bin/lipo "$app/Contents/MacOS/Crust" -verify_arch x86_64 arm64
/usr/bin/codesign --verify --strict --all-architectures --verbose=2 "$app"

# Compile the embedded dialogs without showing UI on a hosted runner.
python3 - "$work" <<'PY'
from pathlib import Path
import re, subprocess, sys
scripts = re.findall(r'r#"(.*?)"#', Path("src/ui/mac.rs").read_text(), re.S)
if not scripts:
    sys.exit("No Mac dialogs found")
for index, script in enumerate(scripts):
    dest = Path(sys.argv[1]) / f"dialog-{index}.scpt"
    subprocess.run(["/usr/bin/osacompile", "-o", dest, "-e", script], check=True)
PY
cargo test --locked --release
cargo test --locked --release fresh_profile -- --ignored --nocapture
