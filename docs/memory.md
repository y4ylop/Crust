# Measuring Crust memory use

Measure the whole browser process tree. Crust uses Firefox ESR for the browser window, web content and extensions. Measuring just the Rust launcher misses almost all the memory used while browsing.

## Idle memory in 0.8.0

After two minutes on Home, Crust 0.8.0 used **13.5% less RAM than 0.7.0** and **16.3% less than Firefox with the same extensions**. On one local page, the differences were 11.5% and 22.3% respectively. Firefox without extensions used the least memory at two minutes in both scenarios.

The table shows whole-browser proportional set size (PSS) in MiB. The test left **Save memory** on and the browser untouched. No tabs went to sleep and no one clicked the manual button. Automatic cleanup targets idle use. Early readings varied and some were higher than 0.7.0. In several 10-second Home samples the extension process had yet to appear. Use the two-minute rows for comparisons.

| Workload | Crust 0.8.0 | Crust 0.7.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 10 s | 553.0 | 569.4 | 701.7 | 453.9 |
| Home, 30 s | 593.6 | 578.2 | 769.3 | 422.1 |
| Home, 2 min | 492.9 | 569.6 | 589.1 | 419.9 |
| One page, 10 s | 598.9 | 570.6 | 634.8 | 431.3 |
| One page, 30 s | 616.6 | 550.1 | 753.6 | 429.7 |
| One page, 2 min | 489.9 | 553.4 | 630.8 | 426.5 |

### Where the savings came from

At two minutes, the main browser process used 80.2 MiB less on Home and 57.5 MiB less on one page compared with 0.7.0. The extension process did not show a consistent improvement. Crust leaves uBlock Origin and Bitwarden enabled by default. Their memory use can rise again after cleanup.

| Workload | Crust 0.8.0 | Crust 0.7.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, extension process | 182.2 | 176.5 | 186.3 | 36.6 |
| Home, main process | 228.1 | 308.3 | 281.8 | 263.0 |
| One page, extension process | 183.0 | 187.9 | 210.7 | 35.1 |
| One page, main process | 228.3 | 285.8 | 276.1 | 263.2 |

These rows are independent medians for two process types. They exclude the other browser processes. Using **Alt+Shift+M → Free memory now** asks the same memory service to run on demand. Releasing caches can cause a brief pause and more CPU work when a page needs them again. This test measures neither responsiveness nor battery use.

<details>
<summary>See the three launches and test conditions</summary>

| Workload | Crust 0.8.0 | Crust 0.7.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 10 s, run 1 | 699.9 | 681.2 | 779.4 | 453.9 |
| Home, 10 s, run 2 | 401.0 | 569.4 | 507.6 | 303.6 |
| Home, 10 s, run 3 | 553.0 | 433.2 | 701.7 | 456.3 |
| Home, 30 s, run 1 | 619.8 | 643.2 | 770.4 | 423.4 |
| Home, 30 s, run 2 | 553.5 | 578.2 | 747.6 | 422.1 |
| Home, 30 s, run 3 | 593.6 | 558.4 | 769.3 | 421.2 |
| Home, 2 min, run 1 | 492.9 | 569.9 | 544.5 | 419.6 |
| Home, 2 min, run 2 | 490.6 | 569.6 | 590.2 | 420.6 |
| Home, 2 min, run 3 | 496.9 | 569.3 | 589.1 | 419.9 |
| One page, 10 s, run 1 | 598.9 | 570.6 | 650.0 | 436.1 |
| One page, 10 s, run 2 | 611.3 | 584.9 | 618.4 | 431.3 |
| One page, 10 s, run 3 | 538.3 | 542.0 | 634.8 | 427.0 |
| One page, 30 s, run 1 | 616.6 | 620.2 | 763.8 | 433.6 |
| One page, 30 s, run 2 | 622.1 | 550.1 | 650.3 | 429.7 |
| One page, 30 s, run 3 | 614.4 | 546.7 | 753.6 | 428.8 |
| One page, 2 min, run 1 | 487.6 | 551.9 | 630.8 | 429.9 |
| One page, 2 min, run 2 | 490.9 | 553.4 | 592.1 | 419.7 |
| One page, 2 min, run 3 | 489.9 | 556.3 | 638.1 | 426.5 |

Each launch used a fresh copy of a prepared profile on x86-64 Debian 13 with headless Firefox ESR 153.9.0 and only loopback networking. Both Crust versions used the same starting profile contents. All cases except bare Firefox had signed uBlock Origin 1.78.0 and Bitwarden 2026.11.2. Profiles contained no personal browsing data. The four browsers ran side by side in rotating launch order. Some builds and other tests ran on the same machine.

Home timings start after launching the group. One-page timings start once all browsers report loading a local reading list of 200 entries. Each checkpoint uses the median of three samples taken three seconds apart. The summary uses the median of the three launches. Shared pages count proportionally. Absolute numbers will vary with hardware, tabs and caches. A helper named `crashreporter` appeared in 2 individual samples. Its memory is included in the totals. All four browser parents completed the runs.

The benchmark used the 0.8.0 build before the manual button and its completion handling were added. The automatic cleanup service, timing and eligibility rules were the same. Separate browser tests exercised the button on ESR 115 and ESR 153.

</details>

[All 216 process samples](memory-0.8.0-startup.json) · [Measurement script](../tests/memory.py) · [Memory controls](home.md#free-unused-memory)

### What the extensions cost

One separate run compared all four installation choices on Crust 0.8.0. At two minutes, enabling both extensions used **164.6 MiB more** on Home than enabling neither. Both extensions share a process with other browser components, so adding their individual figures will double-count some costs.

| Home | Both | uBlock Origin only | Bitwarden only | Neither |
| --- | ---: | ---: | ---: | ---: |
| All processes, 30 s | 552.0 | 437.0 | 402.5 | 280.9 |
| All processes, 2 min | 430.6 | 359.7 | 355.0 | 266.0 |
| Extension process, 30 s | 237.9 | 158.1 | 110.0 | 28.2 |
| Extension process, 2 min | 162.9 | 93.3 | 100.5 | 25.3 |

This experiment used four fresh profiles with the matching signed packages already available locally. The installations shared read-only engine libraries and resource archives on disk. Linux divides the memory for shared pages between users of those pages. Compare columns within this experiment only. A signed-in vault, different filter lists and real websites may change these numbers.

[All 24 extension comparison samples](memory-0.8.0-bundles.json)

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
  for v in 0.7.0 0.8.0; do
    mkdir "$work/$v"
    (cd "packages/$v" && sha256sum -c SHA256SUMS)
    tar -xzf "packages/$v/Crust-$v-Linux-x86_64.tar.gz" -C "$work/$v"
  done
  python3 tests/memory.py --firefox "$ESR" --bare --prepare "$work/cases" \
    --crust "$work/0.8.0/Crust-Linux/crust" \
    --previous "$work/0.7.0/Crust-Linux/crust"
)
```

Preparation needs internet access. The two launchers download verified runtimes and extensions. The test also copies the clean Firefox directory and initializes each profile. Leave out `--previous` and `--bare` to compare just Crust and Firefox with matching extensions.

For the measurements, disconnect the test machine from external networks or use a network namespace with only loopback enabled. The script itself does not block network access. The test pages use four local addresses from `127.0.0.1` through `127.0.0.4`. Run the following command from the same shell.

```sh
python3 tests/memory.py --prepared "$work/cases" --phase startup
```

Each run checks the engine and extensions again and works on copies of the prepared profiles. Repeat the command to check variation. Use `--phase home`, `--phase single`, `--phase tabs` or `--phase idle` for one scenario. To repeat the earlier 12-tab comparison, prepare 0.5.0 and 0.6.0 instead, then use `--phase suite`. Keep the temporary directory for the optional extension comparison below. Delete it when finished. To test the comparison script without running any browsers, run `python3 -B -m unittest discover -s tests`.

### Compare extension choices

Use the same extracted 0.8.0 launcher and temporary directory. The preparation command needs network access and creates four independent Crust installations. Allow several GB of additional disk space. It checks that each profile has exactly the expected active signed extensions and compares their versions.

```sh
python3 tests/memory.py --crust "$work/0.8.0/Crust-Linux/crust" --bundles --prepare "$work/bundles"
```

Disconnect from external networks again, leaving loopback available. Run this before deleting the temporary directory.

```sh
python3 tests/memory.py --prepared "$work/bundles" --phase home
```

## Check behavior on your desktop

Open **Commands → Sleeping tabs**. Pin one tab, type into a form in another, leave a third page untouched and switch to Home. After six minutes, check which tabs stayed awake and reopen the sleeping page. Save work before experimenting.
