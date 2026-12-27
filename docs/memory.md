# Measuring Crust memory use

Measure the whole browser process tree. Crust uses Firefox ESR for the browser window, web content and extensions. Measuring just the Rust launcher misses almost all the memory used while browsing.

## Linux results for 0.6.0

Crust used **12% less RAM** than Firefox with the same two extensions after two minutes with 12 tabs open. None of the tabs had gone to sleep yet. After eligible background tabs went to sleep, the gap grew to **38%**.

The table gives median memory use in MiB from one controlled run. Smaller numbers mean less RAM.

| Workload | Crust 0.6.0 | Crust 0.5.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 30 s | 639.3 | 677.6 | 620.3 | 423.6 |
| Home, 2 min | 554.2 | 589.7 | 553.6 | 423.8 |
| 12 tabs, 30 s | 1026.2 | 961.3 | 928.2 | 546.2 |
| 12 tabs, 2 min | 749.9 | 855.7 | 853.1 | 546.1 |
| 12 tabs, 6 min 45 s | 428.7 | 707.3 | 696.0 | 448.6 |

**With all 12 tabs loaded**, Crust ran eight isolated web processes for four sites. Firefox and Crust 0.5.0 each ran twelve. Crust also avoided keeping three spare web processes ready. Site isolation stayed on. These changes matter most when you open multiple tabs from the same site.

**After the idle timer**, Crust had one isolated web process left. The other browsers still had twelve. Sleeping tabs keep their place in the tab bar and reload when selected. An active call, a form with saved data or a page with recorded interaction can reduce the savings.

**At startup and on Home**, Crust had no consistent advantage. With 12 tabs at 30 seconds, it used 98 MiB more than matching Firefox. Its extension process alone used about 362 MiB in the middle sample, compared with 171 MiB in Firefox. Home alone was within 1 MiB of matching Firefox after two minutes. With all 12 pages loaded, Firefox without either extension used less RAM than Crust.

[Raw samples](memory-0.6.0.json) include process counts, totals and memory by process name. The labels `Crust`, `Previous`, `Firefox` and `Firefox-bare` follow the order of the table.

## Method

The test uses headless Firefox ESR 153.9.0 on x86-64 Debian. It opens one Home tab in each browser, then starts fresh processes with 12 local reading lists on four different loopback addresses, three pages per site. Each list contains 200 short entries. There are no artificial memory allocations or external page dependencies. The test leaves background tabs untouched. Streaming sites, Web apps, hardware acceleration and pages that you interact with can behave differently.

Crust and the matching Firefox case have uBlock Origin 1.78.0 and Bitwarden 2026.11.2 enabled. The bare Firefox case uses the same Firefox distribution with neither extension added. The script checks engine metadata, add-on versions, activation and signing before measuring. The four browsers run side by side with separate temporary profiles and home directories. For these measurements, the test machine reused prepared profiles and ran all four browsers in a Linux network namespace with only loopback available. Each number is the median of three samples three seconds apart. Samples start at 30 and 120 seconds, then at 405 seconds for the idle case. Crust checks inactive tabs once a minute.

Memory is the sum of Linux proportional set size (PSS) for the parent and its descendants, in MiB. Shared pages count proportionally. A process monitor that sums resident sizes can report different figures. The script uses a screenshot run to initialize each profile before copying it for a measurement. Background extension work can still cause large variations, especially shortly after launch.

## Reproduce the comparison

Run the test with your own trusted packages in a disposable directory. Use Python 3.10 or newer, the [Linux dependencies](../INSTALL.md#fedora-workstation) and a system that allows your own processes to read `/proc/PID/smaps_rollup`. Allow several GB of temporary disk and memory and about 12 minutes. Close unrelated applications. Never use a personal Firefox profile as a test fixture.

From the repository root, extract a clean copy of the [official ESR archive](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/linux-x86_64/en-US/firefox-153.9.0esr.tar.xz). Check its hash against [Mozilla's checksums](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/SHA256SUMS). Set `ESR` to the extracted directory containing `firefox` and `application.ini`.

```sh
ESR="$HOME/Downloads/firefox"
work=$(mktemp -d)
(
  set -e
  for v in 0.5.0 0.6.0; do
    mkdir "$work/$v"
    (cd "packages/$v" && sha256sum -c SHA256SUMS)
    tar -xzf "packages/$v/Crust-$v-Linux-x86_64.tar.gz" -C "$work/$v"
  done
  python3 tests/memory.py --firefox "$ESR" --bare --prepare "$work/cases" \
    --crust "$work/0.6.0/Crust-Linux/crust" \
    --previous "$work/0.5.0/Crust-Linux/crust"
)
```

Preparation needs internet access. The two launchers download verified runtimes and extensions. The test also copies the clean Firefox directory and initializes each profile. Leave out `--previous` and `--bare` to compare just Crust and Firefox with matching extensions.

For the measurements, disconnect the test machine from external networks or use a network namespace with only loopback enabled. The script itself does not block network access. The test pages use four local addresses from `127.0.0.1` through `127.0.0.4`. Run the following command from the same shell.

```sh
python3 tests/memory.py --prepared "$work/cases" --phase suite
```

Each run checks the engine and extensions again and works on copies of the prepared profiles. Repeat the command to check variation. Use `--phase home`, `--phase tabs` or `--phase idle` for a single scenario. Delete the temporary directory printed by `echo "$work"` when finished. To test the comparison script without running any browsers, run `python3 -B -m unittest discover -s tests`.

## Check behavior on your desktop

Open **Commands → Sleeping tabs**. Pin one tab, type into a form in another, leave a third page untouched and switch to Home. After six minutes, check which tabs stayed awake and reopen the sleeping page. Save work before experimenting.
