# Mobile blocking experiment

The [mobile roadmap](../docs/roadmap.md#0100-android-apk) calls for small native apps with a common set of ad and tracking domains. This directory contains a rule compiler and an iOS icon. There is no installable app here yet.

Edit the sorted hostnames in [domains.txt](domains.txt). Each hostname covers itself and its subdomains. The list is an initial sample and can block legitimate features on some sites. It has no cosmetic filters, scriptlets or remote updates. Crust needs site exceptions, compatibility tests and a way to review false positives before rollout.

## Build and check

Run from the repository root with Rust and Python 3.

~~~sh
mkdir -p dist/mobile
rustc --edition 2021 --test mobile/rules.rs -o dist/mobile/check
dist/mobile/check
rustc --edition 2021 mobile/rules.rs -o dist/mobile/rules
dist/mobile/rules dist/mobile/generated
python3 mobile/tests/rules.py dist/mobile/generated
cmp dist/mobile/generated/Blockers.json mobile/ios/Blockers.json
~~~

The compiler emits a plain list for Android hostname matching and a JSON file for WebKit. If you change the list, review the output and copy the new JSON to the iOS directory before committing. The Python check exercises canonical URL examples. Actual WebKit compilation, Android request interception and on-device testing are still pending.
