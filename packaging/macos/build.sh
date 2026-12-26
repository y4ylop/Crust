#!/usr/bin/env bash
# Build a universal Mac launcher. Use Apple's tools on macOS or rcodesign
# with two configured Cargo cross linkers on a non-Apple build machine.
set -euo pipefail
cd "$(dirname "$0")/../.."
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
out="$PWD/dist/release-$version"
mkdir -p "$out"
stage=$(mktemp -d "$PWD/dist/macos.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
app="$stage/Crust.app"
exe="$app/Contents/MacOS/Crust"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
python3 packaging/macos/bundle.py "$app" "$version"
cp docs/macOS.txt "$stage/START-HERE.txt"
cp LICENSE THIRD-PARTY.txt "$stage/"
cp "$(rustc --print sysroot)/share/doc/rust/COPYRIGHT-library.html" "$stage/Rust-library-notices.html"
MACOSX_DEPLOYMENT_TARGET=10.13 cargo build --locked --release --target x86_64-apple-darwin
MACOSX_DEPLOYMENT_TARGET=11.0 cargo build --locked --release --target aarch64-apple-darwin
targets=${CARGO_TARGET_DIR:-target}
intel="$targets/x86_64-apple-darwin/release/crust"
arm="$targets/aarch64-apple-darwin/release/crust"
if [[ $(uname -s) == Darwin ]]; then
    /usr/bin/lipo -create "$intel" "$arm" -output "$exe"
    /usr/bin/lipo "$exe" -verify_arch x86_64 arm64
    /usr/bin/codesign --force --sign - --timestamp=none "$app"
    /usr/bin/codesign --verify --strict --all-architectures "$app"
else
    rcodesign macho-universal-create --output "$exe" "$intel" "$arm"
    chmod 755 "$exe"
    rcodesign sign "$app"
    python3 packaging/macos/check.py "$app"
fi
archive="$out/Crust-$version-macOS-Universal.zip"
python3 - "$stage" "$archive" <<'PY'
from pathlib import Path
import hashlib, sys, zipfile
stage, archive = map(Path, sys.argv[1:])
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
    for path in sorted(stage.rglob("*")):
        if path.is_file():
            bundle.write(path, path.relative_to(stage))
print(hashlib.sha256(archive.read_bytes()).hexdigest(), " ", archive.name, sep="")
PY
