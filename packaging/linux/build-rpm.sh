#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
root="$PWD/dist/rpmbuild"
mkdir -p "$root"/{SOURCES,BUILD,BUILDROOT,RPMS,SRPMS,SPECS}
desktop-file-validate packaging/linux/crust.desktop
cp target/release/crust packaging/linux/crust.desktop ui/crust.svg LICENSE THIRD-PARTY.txt \
    dist/Crust-Linux/HOME.md docs/Fedora.txt dist/Crust-Linux/Rust-library-notices.html "$root/SOURCES/"
rpmbuild -bb --define "_topdir $root" --define 'debug_package %{nil}' packaging/linux/crust.spec
