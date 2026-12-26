#!/usr/bin/env bash
# Build the Linux and Windows packages, optionally including the universal Mac app.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
grep -Fxq "!define VERSION \"$version\"" packaging/windows/crust.nsi
grep -Eq "^Version: +${version}$" packaging/linux/crust.spec
notices="$(rustc --print sysroot)/share/doc/rust/COPYRIGHT-library.html"
test -s "$notices" || { echo "Missing Rust library notices in $notices" >&2; exit 1; }

cargo build --locked --release
cargo build --locked --release --target x86_64-pc-windows-gnu
out="dist/release-$version"
linux=dist/Crust-Linux
windows=dist/Crust-Windows
mkdir -p "$out" "$linux" "$windows"
common=(HOME.md LICENSE.txt Rust-library-notices.html SHA256SUMS.txt START-HERE.txt THIRD-PARTY.txt)
for dir in "$linux" "$windows"; do
    cp LICENSE "$dir/LICENSE.txt"
    cp THIRD-PARTY.txt "$dir/"
    cp "$notices" "$dir/Rust-library-notices.html"
    sed "s|\.\./INSTALL.md|https://github.com/y4ylop/Crust/blob/v$version/INSTALL.md|g" docs/home.md > "$dir/HOME.md"
done
cp docs/Fedora.txt "$linux/START-HERE.txt"
cp ui/crust.svg packaging/linux/{install-user.sh,crust.desktop} target/release/crust "$linux/"
cp docs/Windows.txt "$windows/START-HERE.txt"
cp target/x86_64-pc-windows-gnu/release/crust.exe "$windows/Crust.exe"
(cd "$linux" && sha256sum crust > SHA256SUMS.txt)
(cd "$windows" && sha256sum Crust.exe > SHA256SUMS.txt)

# Only ship the listed files, even if an archive has been opened in dist/.
tar --sort=name --owner=0 --group=0 --numeric-owner -czf "$out/Crust-$version-Linux-x86_64.tar.gz" \
    -C dist "${common[@]/#/Crust-Linux/}" Crust-Linux/{crust,crust.svg,crust.desktop,install-user.sh}
python3 - "$out/Crust-$version-Windows-x64.zip" "${common[@]}" Crust.exe <<'PY'
from pathlib import Path
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for name in sys.argv[2:]:
        archive.write(Path("dist/Crust-Windows") / name, "Crust-Windows/" + name)
PY
bash packaging/linux/build-rpm.sh
makensis -V2 packaging/windows/crust.nsi
cp "dist/rpmbuild/RPMS/x86_64/crust-browser-$version-1.x86_64.rpm" \
   "dist/Crust-$version-Windows-x64-Setup.exe" "$out/"
extras=()
if [[ "${CRUST_INCLUDE_MACOS:-0}" == 1 ]]; then
    bash packaging/macos/build.sh
    extras+=("Crust-$version-macOS-Universal.zip")
fi
(
    cd "$out"
    sha256sum "Crust-$version-Linux-x86_64.tar.gz" "Crust-$version-Windows-x64-Setup.exe" \
        "Crust-$version-Windows-x64.zip" "crust-browser-$version-1.x86_64.rpm" "${extras[@]}" > SHA256SUMS
    sha256sum -c SHA256SUMS
)
