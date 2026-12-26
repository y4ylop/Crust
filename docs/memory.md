# Measuring Crust memory use

Compare the entire browser process tree. The Rust launcher is only one part of Crust, and most of the memory belongs to Firefox processes and extensions.

## Linux comparison

This comparison measures one workload. The test uses headless Firefox ESR 153.9.0 on x86-64 Debian. It opens one Home tab in each browser, then starts fresh processes with 12 local reading lists on four different loopback addresses, three pages per site. Each list contains 200 short entries. There are no artificial memory allocations or external page dependencies. The test leaves background tabs untouched. Streaming sites, Web apps, hardware acceleration and pages that you interact with can behave differently.

Crust and the matching Firefox case have uBlock Origin 1.78.0 and Bitwarden 2026.11.2 enabled. The bare Firefox case uses the same Firefox distribution with neither extension added. The script checks engine metadata, add-on versions, activation and signing before measuring. The four browsers run side by side with separate temporary profiles and home directories. Each number is the median of three samples three seconds apart. Samples start at 30 and 120 seconds, then at 405 seconds for the idle case. Crust checks inactive tabs once a minute.

Memory is the sum of Linux proportional set size (PSS) for the parent and its descendants, in MiB. Shared pages count proportionally. A process monitor that sums resident sizes can report different figures. The script uses a screenshot run to initialize each profile before copying it for a measurement. Background extension work can still cause large variations, especially shortly after launch.

## Reproduce the comparison

Use Python 3.10 or newer, the [Linux dependencies](../INSTALL.md#fedora-workstation) and a system that allows your own processes to read `/proc/PID/smaps_rollup`. Allow several GB of temporary disk and memory and about 12 minutes. Close unrelated applications. Never use a personal Firefox profile as a test fixture.

From the repository root, extract a clean copy of the [official ESR archive](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/linux-x86_64/en-US/firefox-153.9.0esr.tar.xz). Check its hash against [Mozilla's checksums](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/SHA256SUMS). Set `ESR` to the extracted directory containing `firefox` and `application.ini`.

```sh
ESR="$HOME/Downloads/firefox"
(
  set -e
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"' EXIT
  for v in 0.5.0 0.6.0; do
    mkdir "$work/$v"
    (cd "packages/$v" && sha256sum -c SHA256SUMS)
    tar -xzf "packages/$v/Crust-$v-Linux-x86_64.tar.gz" -C "$work/$v"
  done
  python3 tests/memory.py --firefox "$ESR" --bare --phase suite \
    --crust "$work/0.6.0/Crust-Linux/crust" \
    --previous "$work/0.5.0/Crust-Linux/crust"
)
```

Both launchers download verified runtimes and extensions into temporary directories. The script copies the clean Firefox directory for the comparisons. Leave out `--previous` and `--bare` to compare just the new build and Firefox with matching extensions. Use `--phase home`, `--phase tabs` or `--phase idle` for a single scenario.

For an interactive check, open **Commands → Sleeping tabs**. Pin one tab, type into a form in another, leave a third page untouched and switch to Home. After six minutes, check which tabs stayed awake and reopen the sleeping page. Save work before experimenting.
