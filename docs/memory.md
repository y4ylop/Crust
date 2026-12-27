# Measuring Crust memory use

Measure the whole browser process tree. Crust uses Firefox ESR for the browser window, web content and extensions. Measuring just the Rust launcher misses almost all the memory used while browsing.

## Startup and one open tab in 0.7.0

With one local page open for two minutes, Crust 0.7.0 used **44.6 MiB less RAM (7.8%)** than Firefox with the same extensions. Crust came in lower in all three runs. Against Crust 0.6.0 the median fell by 10.2 MiB, but 0.7.0 used slightly more in two of the three runs.

Home used **92.2 MiB less than 0.6.0** at the 10-second checkpoint. The advantage faded. At two minutes Home used 9.1 MiB more than 0.6.0 and 20 MiB more than Firefox with both extensions. Firefox without extensions used the least RAM at every checkpoint. These results cover only Home and one simple page. The 30-second readings varied substantially between launches.

All figures are in MiB of proportional set size (PSS). Lower numbers mean less memory. Each row shows the median of three launches, using three samples per launch.

| Workload | Crust 0.7.0 | Crust 0.6.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 10 s | 678.0 | 770.2 | 776.8 | 452.3 |
| Home, 30 s | 627.1 | 648.3 | 618.0 | 424.3 |
| Home, 2 min | 562.4 | 553.3 | 542.4 | 415.9 |
| One page, 10 s | 553.6 | 548.1 | 622.2 | 430.6 |
| One page, 30 s | 551.7 | 601.1 | 759.9 | 432.2 |
| One page, 2 min | 528.5 | 538.7 | 573.1 | 428.5 |

### What changed

- On the built-in Home and New Tab pages, Crust skips Firefox’s second, hidden feed when it recognizes the empty template. Private pages, unexpected templates and custom start URLs keep their usual behavior.
- The Home clock pauses in hidden tabs. Crust avoids reapplying unchanged wallpaper images and custom CSS. The wallpaper preview only needs the full image while Customize is open.
- In **Save memory** mode, Crust lowers the default ceiling for short-lived JavaScript objects to 16 MiB where it was higher. The garbage collector also gets smaller thresholds for new allocations and rapid heap growth. This can increase CPU use on script-heavy pages. To compare with the original engine settings, choose **Alt+Shift+M → Firefox defaults** and restart.

### How to read the measurements

The test launched the four browsers side by side on x86-64 Debian, with fresh copies of prepared profiles, headless Firefox ESR 153.9.0 and a network namespace limited to loopback. Both Crust versions used the same initial profile contents. The matching Firefox profile had the same signed uBlock Origin 1.78.0 and Bitwarden 2026.11.2 extensions. The last column measures Firefox with neither extension.

Each round launched Home, closed the browsers and launched one local page with 200 short entries. The launch order rotated between rounds. Home timings start after starting the processes. The single-page timer starts after every browser reports that the page loaded. At each checkpoint the test took three samples three seconds apart. The 10-second figures describe early memory use. Timing first paint or measuring the peak would require a different test. The five-minute tab timer never fired. Other tests and builds shared the machine during portions of the run. The final packages include layout changes to the Sleeping tabs panel made after the benchmark build. The panel stayed closed throughout the test.

<details>
<summary>See each launch separately</summary>

| Workload | Crust 0.7.0 | Crust 0.6.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 10 s, run 1 | 678.0 | 774.2 | 800.5 | 463.0 |
| Home, 10 s, run 2 | 675.8 | 648.9 | 776.8 | 443.1 |
| Home, 10 s, run 3 | 705.9 | 770.2 | 760.9 | 452.3 |
| Home, 30 s, run 1 | 680.4 | 720.7 | 623.5 | 423.3 |
| Home, 30 s, run 2 | 579.5 | 648.3 | 582.2 | 424.3 |
| Home, 30 s, run 3 | 627.1 | 629.1 | 618.0 | 425.7 |
| Home, 2 min, run 1 | 572.5 | 593.7 | 532.3 | 411.0 |
| Home, 2 min, run 2 | 562.4 | 548.1 | 542.4 | 415.9 |
| Home, 2 min, run 3 | 556.3 | 553.3 | 548.0 | 421.1 |
| One page, 10 s, run 1 | 605.7 | 731.2 | 622.2 | 430.0 |
| One page, 10 s, run 2 | 553.6 | 548.1 | 772.2 | 430.6 |
| One page, 10 s, run 3 | 548.1 | 546.8 | 605.9 | 431.1 |
| One page, 30 s, run 1 | 550.1 | 589.9 | 759.9 | 432.2 |
| One page, 30 s, run 2 | 551.7 | 608.5 | 639.3 | 432.0 |
| One page, 30 s, run 3 | 626.5 | 601.1 | 777.9 | 432.5 |
| One page, 2 min, run 1 | 528.5 | 524.0 | 571.0 | 422.6 |
| One page, 2 min, run 2 | 527.9 | 538.7 | 573.1 | 430.2 |
| One page, 2 min, run 3 | 549.2 | 547.1 | 642.4 | 428.5 |

</details>

[Raw process samples](memory-0.7.0.json) · [Measurement script](../tests/memory.py) · [Memory settings](home.md#sleeping-tabs)

## Earlier 12-tab comparison for 0.6.0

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

### Method for the 0.6.0 run

The test uses headless Firefox ESR 153.9.0 on x86-64 Debian. It opens one Home tab in each browser, then starts fresh processes with 12 local reading lists on four different loopback addresses, three pages per site. Each list contains 200 short entries. There are no artificial memory allocations or external page dependencies. The test leaves background tabs untouched. Streaming sites, Web apps, hardware acceleration and pages that you interact with can behave differently.

Crust and the matching Firefox case have uBlock Origin 1.78.0 and Bitwarden 2026.11.2 enabled. The bare Firefox case uses the same Firefox distribution with neither extension added. The script checks engine metadata, add-on versions, activation and signing before measuring. The four browsers run side by side with separate temporary profiles and home directories. For these measurements, the test machine reused prepared profiles and ran all four browsers in a Linux network namespace with only loopback available. Each number is the median of three samples three seconds apart. Samples start at 30 and 120 seconds, then at 405 seconds for the idle case. Crust checks inactive tabs once a minute.

Memory is the sum of Linux proportional set size (PSS) for the parent and its descendants, in MiB. Shared pages count proportionally. A process monitor that sums resident sizes can report different figures. The script uses a screenshot run to initialize each profile before copying it for a measurement. Background extension work can still cause large variations, especially shortly after launch.

## Reproduce the comparison

Run the test with your own trusted packages in a disposable directory. Use Python 3.10 or newer, the [Linux dependencies](../INSTALL.md#fedora-workstation) and a system that allows your own processes to read `/proc/PID/smaps_rollup`. Allow several GB of temporary disk and memory and about 15 minutes. Close unrelated applications. Never use a personal Firefox profile as a test fixture.

From the repository root, extract a clean copy of the [official ESR archive](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/linux-x86_64/en-US/firefox-153.9.0esr.tar.xz). Check its hash against [Mozilla's checksums](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/SHA256SUMS). Set `ESR` to the extracted directory containing `firefox` and `application.ini`.

```sh
ESR="$HOME/Downloads/firefox"
work=$(mktemp -d)
(
  set -e
  for v in 0.6.0 0.7.0; do
    mkdir "$work/$v"
    (cd "packages/$v" && sha256sum -c SHA256SUMS)
    tar -xzf "packages/$v/Crust-$v-Linux-x86_64.tar.gz" -C "$work/$v"
  done
  python3 tests/memory.py --firefox "$ESR" --bare --prepare "$work/cases" \
    --crust "$work/0.7.0/Crust-Linux/crust" \
    --previous "$work/0.6.0/Crust-Linux/crust"
)
```

Preparation needs internet access. The two launchers download verified runtimes and extensions. The test also copies the clean Firefox directory and initializes each profile. Leave out `--previous` and `--bare` to compare just Crust and Firefox with matching extensions.

For the measurements, disconnect the test machine from external networks or use a network namespace with only loopback enabled. The script itself does not block network access. The test pages use four local addresses from `127.0.0.1` through `127.0.0.4`. Run the following command from the same shell.

```sh
python3 tests/memory.py --prepared "$work/cases" --phase startup
```

Each run checks the engine and extensions again and works on copies of the prepared profiles. Repeat the command to check variation. Use `--phase home`, `--phase single`, `--phase tabs` or `--phase idle` for one scenario. To repeat the earlier 12-tab comparison, prepare 0.5.0 and 0.6.0 instead, then use `--phase suite`. Delete the temporary directory printed by `echo "$work"` when finished. To test the comparison script without running any browsers, run `python3 -B -m unittest discover -s tests`.

## Check behavior on your desktop

Open **Commands → Sleeping tabs**. Pin one tab, type into a form in another, leave a third page untouched and switch to Home. After six minutes, check which tabs stayed awake and reopen the sleeping page. Save work before experimenting.
