# Early startup cleanup experiment

Crust 0.9.0 development gives an untouched startup one opportunity to reclaim memory after 18 seconds. It rechecks activity and busy windows before starting. Missed opportunities fall back to the usual once-a-minute timer. No extensions were disabled or modified.

At 30 seconds, whole-browser RAM was lower than 0.8.0 in all three runs of both workloads. The median reduction was **25.1% on Home** and **10.6% on one local page**. Home was higher at 10 seconds, before the early check. The difference narrowed at two minutes. The workloads here do not measure time to first interaction, peak memory, battery use, extension functionality or restored sessions.

## All browser processes

Whole-browser proportional set size (PSS) in MiB. Each cell is the median of three launch medians.

| Workload | Crust 0.9.0 | Crust 0.8.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 10 s | 593.5 | 581.6 | 531.2 | 418.6 |
| Home, 30 s | 514.9 | 687.5 | 620.5 | 422.1 |
| Home, 2 min | 461.3 | 493.5 | 576.4 | 421.8 |
| One page, 10 s | 518.2 | 563.6 | 647.9 | 431.4 |
| One page, 30 s | 546.7 | 611.3 | 768.6 | 431.2 |
| One page, 2 min | 459.2 | 492.4 | 605.0 | 430.6 |

## Shared extension process

These MiB figures are already included in the whole-browser totals. The process includes browser components and both extensions. This comparison cannot attribute the change to one add-on.

| Workload | 0.9.0 development | 0.8.0 | Reduction |
| --- | ---: | ---: | ---: |
| Home, 30 s | 159.4 | 252.8 | 36.9% |
| Home, 120 s | 157.1 | 183.2 | 14.2% |
| One page, 30 s | 247.1 | 247.2 | 0.0% |
| One page, 120 s | 157.7 | 182.9 | 13.8% |

## Method

The [test script](../tests/memory.py) ran the startup scenario in an isolated loopback-only network on x86-64 Debian 13 with headless Firefox ESR 153.9.0. We reused prepared profiles, including identical starting profile contents for the two Crust versions. All except bare Firefox used signed uBlock Origin 1.78.0 and Bitwarden 2026.11.2. Each round launched the four browsers side by side with rotating order. Some other builds and checks ran on the same host.

Home timing starts at group launch. The single-page clock starts when all four browsers report loading a local 200-entry reading list. The script took three samples three seconds apart at each checkpoint. The extension process was absent from some early samples. Treat these figures as directional until on-device checks cover normal browsing.

[All 216 samples](memory-0.9.0-startup.json) · [Release goals](roadmap.md#090-desktop-memory) · [Previous measurements](memory.md)

## Launch medians

| Workload | Crust 0.9.0 | Crust 0.8.0 | Firefox with both extensions | Firefox without extensions |
| --- | ---: | ---: | ---: | ---: |
| Home, 10 s, run 1 | 710.1 | 680.6 | 652.6 | 457.5 |
| Home, 10 s, run 2 | 593.5 | 581.6 | 513.3 | 384.8 |
| Home, 10 s, run 3 | 539.3 | 328.1 | 531.2 | 418.6 |
| Home, 30 s, run 1 | 603.8 | 702.9 | 606.3 | 418.4 |
| Home, 30 s, run 2 | 488.4 | 687.5 | 620.5 | 422.1 |
| Home, 30 s, run 3 | 514.9 | 582.6 | 627.2 | 424.0 |
| Home, 2 min, run 1 | 459.2 | 493.2 | 562.0 | 412.0 |
| Home, 2 min, run 2 | 461.3 | 493.5 | 576.4 | 421.8 |
| Home, 2 min, run 3 | 471.6 | 495.0 | 609.1 | 423.1 |
| One page, 10 s, run 1 | 459.6 | 563.6 | 773.5 | 434.2 |
| One page, 10 s, run 2 | 555.7 | 646.2 | 603.9 | 431.4 |
| One page, 10 s, run 3 | 518.2 | 542.2 | 647.9 | 425.5 |
| One page, 30 s, run 1 | 479.2 | 547.2 | 834.1 | 434.0 |
| One page, 30 s, run 2 | 550.4 | 618.7 | 763.2 | 431.2 |
| One page, 30 s, run 3 | 546.7 | 611.3 | 768.6 | 426.5 |
| One page, 2 min, run 1 | 457.7 | 494.4 | 605.0 | 433.1 |
| One page, 2 min, run 2 | 459.2 | 492.4 | 639.6 | 430.6 |
| One page, 2 min, run 3 | 469.3 | 490.4 | 595.3 | 424.8 |
