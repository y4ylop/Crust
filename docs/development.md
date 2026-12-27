# Building Crust

Crust builds for x86-64 Windows, x86-64 Linux, Intel Macs and Apple silicon Macs. Use [Rust](https://rustup.rs/) 1.93 or newer. The locked dependency versions live in [Cargo.lock](../Cargo.lock).

Clone the repository, or extract the source ZIP and open the directory containing `Cargo.toml`.

```sh
git clone https://github.com/y4ylop/Crust.git
cd Crust
```

## macOS

Use a current development Mac with Xcode Command Line Tools, Rust and Python 3. To run a local build, start in the repository root. The first command installs the browser with both extensions in your normal Crust data folder. Omit it to use the interactive extension picker.

```sh
cargo run --release --locked -- --setup-only
cargo run --release --locked
```

To package a Universal app, install both Rust targets and the Rust documentation component for its license notices.

```sh
rustup target add x86_64-apple-darwin aarch64-apple-darwin
rustup component add rust-docs
bash packaging/macos/build.sh
```

The build targets macOS 10.13 on Intel and 11.0 on Apple silicon. It builds the Finder icon from Crust's PNGs, combines both executables with `lipo`, applies an ad hoc signature and checks the bundle with `codesign`. The ZIP appears in `dist/release-VERSION`. This procedure provides no Developer ID or notarization.

[src/macos.rs](../src/macos.rs) selects the engine, mounts the verified disk image read-only, copies Firefox with `ditto` and checks the original app signature. The launcher adds distribution extensions and AutoConfig files to that private copy under `Contents/Resources`. Check for any macOS signature or launch errors after configuration and after Firefox updates. Never modify the user's existing Firefox.app.

## Windows

Install the Visual Studio C++ Build Tools with the **Desktop development with C++** workload and Windows SDK. Use the x64 MSVC Rust toolchain. The build uses the Windows resource compiler to embed the icon, version information and common controls manifest.

Run these commands in PowerShell from the repository root.

```powershell
cargo build --release --locked
.\target\release\crust.exe
```

To start the profile chooser directly, use `.\target\release\crust.exe --choose`.

## Linux

Install a C linker such as GCC and the [runtime dependencies](../INSTALL.md#fedora-workstation). From the repository root, run the following commands.

```sh
cargo build --release --locked
./target/release/crust
```

The Windows GNU target also builds from Linux with the x86-64 MinGW-w64 compiler, linker and `windres` on your path.

```sh
rustup target add x86_64-pc-windows-gnu
cargo build --release --locked --target x86_64-pc-windows-gnu
```

The cross-compiled executable is `target/x86_64-pc-windows-gnu/release/crust.exe`.

## Packaging

On an x86-64 Linux builder, install the GNU Windows target and MinGW-w64 as above. Add NSIS 3, rpm-build, desktop-file-utils, Python 3, GNU tar and the Rust library copyright notices supplied with the toolchain. Build the standalone archives, Fedora RPM, Windows installer and checksums together.

```sh
bash packaging/release.sh
```

The output is under `dist/release-VERSION`. Before tagging, compare package contents to the release builds, run the extracted launcher with `--help`, check the desktop entry, and test install, upgrade and uninstall on each target OS. Windows and Linux packages are unsigned.

To include the Mac ZIP in the same checksum file, run `CRUST_INCLUDE_MACOS=1 bash packaging/release.sh`. On a Linux builder this also needs both Apple Rust targets, configured Cargo cross linkers and `rcodesign` (tested with 0.29.0). Reserve space for signature commands in the Mach-O headers, for example with `-Wl,-headerpad,0x1000` in a Zig linker wrapper. [check.py](../packaging/macos/check.py) checks both deployment targets, executable pages and resource hashes. Repeat the checks with Apple's tools on a Mac.

## Tests

The default suite covers profile names, extension selection, URL handling, download verification, profile preservation and extension status reporting. It does not launch Firefox.

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

The first-run test downloads the pinned runtime and both extensions into a temporary directory. It renders a local page in headless Firefox, verifies both signed extensions are active and checks their toolbar placement. No Bitwarden account is needed.

```sh
cargo test --release --locked fresh_profile -- --ignored --nocapture
```

To verify both Mac disk images and all four extension downloads from any host, run the following test.

```sh
cargo test --release --locked mac_downloads_match_checksums -- --ignored
```

On a Mac, run `bash packaging/macos/test.sh` to validate the checked-in release with Apple’s tools, compile the dialogs and exercise the packaged launcher in a temporary home directory. The test selects the engine appropriate to that machine. Also try a Finder download on a clean Intel High Sierra installation and a current Apple silicon Mac. Check Gatekeeper, cancel and retry setup, inspect the Dock, save a pin, quit and reopen. On ESR 115 verify that folders open in separate tabs and controls for unsupported features stay hidden. A headless test cannot cover these steps.

For the Windows archive test, set `CRUST_WIN_INSTALLER` to a local copy of the installer pinned in [install.rs](../src/install.rs). The test verifies the file and extracts it without running it.

```sh
cargo test --release --locked real_windows_archive -- --ignored
```

### Memory checks

Run the [Linux memory comparison](memory.md) when changing process or tab defaults. Use the same exact ESR build in each case. Test the startup switch after restarting the entire browser and repeat on an existing profile with its sleep timer set to Off. Check that private windows and separate sites keep their isolation. A page with a typed form, an active call or a leave warning should stay loaded. With no interaction, an ordinary background page should unload and restore on selection.

## Home page

The Rust launcher embeds the files under [ui/home](../ui/home) and installs them through [src/home.rs](../src/home.rs). A local ESR AutoConfig file registers a window actor for the top-level home and new tab documents in marked Crust profiles. This is privileged browser integration. Review changes to the AutoConfig loader and actors carefully. Extension signing and browser sandbox preferences remain at Firefox's defaults.

The parent checks the document and private browsing state, talks to Places and writes validated settings and one undo snapshot under the active profile. Browser commands use a fixed list of preferences and destinations. Folder commands resolve stored links in the parent and load them with a null principal. The child renders the UI. Separate shadow roots isolate the editable home surface from the settings controls. Dynamic content uses DOM text and validated links.

Run the pure model tests with Node.js 22 or newer. Node is only a test dependency.

```sh
node --test tests/*.mjs
```

For every ESR update, check startup and Ctrl+T with a fresh profile and an upgraded one. Use actual pointer input to group and reorder pins. Change a background with two tabs open, save a bookmark, unpin it and restart. Confirm the bookmark remains. Switch the OS theme in both directions and check the selected tab and wallpaper. Check that private windows keep their own start page. Test the file picker, custom CSS reset and bookmark manager on each desktop. These checks cover browser interfaces that can change between ESR releases.

Test a theme transfer between two profiles with different pins. Reset and undo, then import a Home backup. Confirm that opening a two-link folder creates a named group or a split view, and that closing it preserves the folder. Try a launch with `--extensions none` in a fresh data directory. Check that new profiles retain Firefox password prompts.

## Desktop integration

[Branding.sys.mjs](../ui/home/Branding.sys.mjs) registers a fixed list of browser artwork overrides in marked profiles. It updates the browser window title templates, Help menu and About dialog. It leaves the page title, site favicon, update service and Firefox version alone. Windows receives decoded images through the native window icon service. Linux uses the installed desktop entry and the loose GTK icons under the private runtime. The launcher checks these files on startup. The Mac launcher uses its own ICNS file. The Firefox process can retain Mozilla’s icon in the Dock.

To regenerate the checked-in PNGs after changing [crust.svg](../ui/crust.svg) or the private badge, run `bash ui/branding/export.sh` with Inkscape installed. The installer and Windows launcher also use [crust.ico](../ui/crust.ico).

After an ESR change, open Home, Settings, a private window and **Help → About Crust**. Check the private mask, the localized private window suffix and both version numbers. Open a site with its own icon and verify it survives a tab switch. Check the taskbar and window switcher on Windows and the dock on Fedora. Confirm the native updater is still available outside automation.

[Desktop.sys.mjs](../ui/home/Desktop.sys.mjs) attaches a controller to each normal browser window on delayed startup. Workspace names use Firefox session store window values. Commands and tab search run in the parent process. Home can request a fixed set of panels from its selected tab. It cannot supply tab objects or arbitrary command names to execute. The [command model](../ui/home/commands.mjs) and [release checks](../ui/home/updates.mjs) have separate Node tests.

When testing an ESR change, use a clean test profile and check the following.

- Create two named windows. Open a private window and confirm it stays out of search. With session restore on, quit and check both names after restart.
- Move a local HTTP tab with a form between windows. Check that the typed text survives. Try focus mode with horizontal and vertical tabs and check that Esc restores the original layout.
- Use a pinned page, a form with unsaved data, a page with a leave warning and an idle web tab. Sleep background tabs and confirm only the idle page unloads. Select it and verify the reload.
- In Sleeping tabs, use **Free memory now** with a draft form and several loaded tabs. Check that the form, tab states and both extensions survive. Repeat with Firefox defaults and the sleep timer off. The [idle scheduler](../ui/home/idle.mjs) shares one queue across workspaces. Its clock and cleanup service are injected so the tests can exercise the waiting periods without sleeping.
- Check the privacy panel with an empty profile and a populated one. Compare daily counts to Firefox protections. Verify that no update request goes out until the user opts in or selects **Check now**.

## Changing the defaults

- [src/profile.rs](../src/profile.rs) defines new profiles, preferences and toolbar placements. [ui](../ui) contains the embedded icon and stylesheets. Rebuild and use a new profile name to see changes. For example, run `./target/release/crust --profile layout-test` on Linux.
- [src/install.rs](../src/install.rs) pins the download URLs, sizes and SHA-256 hashes. Check Mozilla's [Firefox checksums](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/SHA256SUMS) and the official add-on records for [uBlock Origin](https://addons.mozilla.org/api/v5/addons/addon/ublock-origin/) and [Bitwarden](https://addons.mozilla.org/api/v5/addons/addon/bitwarden-password-manager/) when updating pins. Check the [ESR 115 checksums](https://archive.mozilla.org/pub/firefox/releases/115.47.0esr/SHA256SUMS) for older Macs. Repeat the first-run test for each platform and engine generation.
- [src/ui/win.rs](../src/ui/win.rs) implements the native Windows setup dialog and profile chooser. [src/main.rs](../src/main.rs) selects the profile and launches Firefox.

Before distributing a build, test both extension popups, private browsing permissions and profile persistence on the target desktop. Use a disposable account for any autofill test. Exclude profile data and credentials from bug reports.
