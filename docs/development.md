# Building Crust

The crate targets x86-64 Windows and Linux. Use [Rust](https://rustup.rs/) 1.93 or newer. The locked dependency versions live in [Cargo.lock](../Cargo.lock).

Clone the repository with a GitHub account that has access, or extract the source ZIP and open the directory containing `Cargo.toml`.

```sh
git clone https://github.com/y4ylop/Crust.git
cd Crust
```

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

## Tests

The default suite covers profile names, URL handling, download verification, profile preservation and extension status reporting. It does not launch Firefox.

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

The first-run test downloads the pinned runtime and both extensions into a temporary directory. It renders a local page in headless Firefox, verifies both signed extensions are active and checks their toolbar placement. No Bitwarden account is needed.

```sh
cargo test --release --locked fresh_profile -- --ignored --nocapture
```

For the Windows archive test, set `CRUST_WIN_INSTALLER` to a local copy of the installer pinned in [install.rs](../src/install.rs). The test verifies the file and extracts it without running it.

```sh
cargo test --release --locked real_windows_archive -- --ignored
```

## Changing the defaults

- [src/profile.rs](../src/profile.rs) defines new profiles, preferences and toolbar placements. [ui](../ui) contains the embedded icon and stylesheets. Rebuild and use a new profile name to see changes. For example, run `./target/release/crust --profile layout-test` on Linux.
- [src/install.rs](../src/install.rs) pins the download URLs, sizes and SHA-256 hashes. Check Mozilla's [Firefox checksums](https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/SHA256SUMS) and the official add-on records for [uBlock Origin](https://addons.mozilla.org/api/v5/addons/addon/ublock-origin/) and [Bitwarden](https://addons.mozilla.org/api/v5/addons/addon/bitwarden-password-manager/) when updating pins. Run the first-run test again on both platforms.
- [src/ui/win.rs](../src/ui/win.rs) implements the native Windows setup dialog and profile chooser. [src/main.rs](../src/main.rs) selects the profile and launches Firefox.

Before distributing a build, test both extension popups, private browsing permissions and profile persistence on the target desktop. Use a disposable account for any autofill test. Exclude profile data and credentials from bug reports.
