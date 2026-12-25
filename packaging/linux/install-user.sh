#!/usr/bin/env bash
# An optional per-user launcher for the standalone Linux archive.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
base="${XDG_DATA_HOME:-$HOME/.local/share}"
[[ "$base" == /* ]] || base="$HOME/.local/share"
apps="$base/applications"
binary="$base/crust-browser/launcher/crust"
icon="$base/icons/hicolor/scalable/apps/crust.svg"
entry="$apps/crust.desktop"
if [[ "${1:-}" == "--uninstall" ]]; then
    if [[ -f "$entry" ]] && grep -qx 'X-Crust-UserInstall=true' "$entry"; then
        rm -f -- "$entry" "$binary" "$icon"
    else
        echo "No user installation found." >&2
        exit 1
    fi
else
    if [[ -f "$entry" ]] && ! grep -qx 'X-Crust-UserInstall=true' "$entry"; then
        echo "An unrelated crust.desktop already exists in $apps." >&2
        exit 1
    fi
    if [[ "$binary" == *['"$%\`']* || "$binary" == *$'\n'* || "$binary" == *$'\r'* ]]; then
        echo "The launcher path contains unsupported characters. Use the RPM." >&2
        exit 1
    fi
    sha256sum -c SHA256SUMS.txt
    mkdir -p "$apps" "$(dirname "$binary")"
    install -Dm644 crust.svg "$icon"
    tmp=$(mktemp "$apps/crust.desktop.XXXXX")
    trap 'rm -f -- "$tmp"' EXIT
    while IFS= read -r line; do
        if [[ "$line" == Exec=/usr/bin/crust* ]]; then
            printf 'Exec="%s"%s\n' "$binary" "${line#Exec=/usr/bin/crust}"
        else
            printf '%s\n' "$line"
        fi
        if [[ "$line" == 'Type=Application' ]]; then echo 'X-Crust-UserInstall=true'; fi
    done <crust.desktop >"$tmp"
    install -m755 crust "$binary"
    chmod 644 "$tmp"
    mv -f -- "$tmp" "$entry"
    echo "Crust is installed. Choose it under Default Applications to open web links."
fi
if command -v update-desktop-database >/dev/null; then update-desktop-database "$apps"; fi
