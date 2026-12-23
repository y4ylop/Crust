<img src="ui/crust.svg" width="72" height="72" alt="Crust">

# Crust

Crust is a small Rust launcher for Firefox ESR. It gives you a compact toolbar, a customizable home screen and a separate browser profile with full [uBlock Origin](https://addons.mozilla.org/firefox/addon/ublock-origin/) and [Bitwarden](https://addons.mozilla.org/firefox/addon/bitwarden-password-manager/) installed.

You can try it alongside your usual browser. Crust keeps its own copy of Firefox and leaves your existing profiles and default browser alone.

![Crust Home with the Tide wallpaper, a clock and a folder of pinned sites](docs/home.png)

## Install 0.2.0

| Platform | Download | First run |
| --- | --- | --- |
| Windows 11 x64 | [Windows ZIP](packages/0.2.0/Crust-0.2.0-Windows-x64.zip?raw=1) | Extract the ZIP and open `Crust.exe`. |
| Fedora Workstation x86-64 | [Linux tarball](packages/0.2.0/Crust-0.2.0-Linux-x86_64.tar.gz?raw=1) | Extract the archive and run `./crust` from the extracted folder. |

The launcher downloads about 120 MB on first run. You don't need Rust or administrator access to use the packaged builds.

**Preview status.** The Windows executable is unsigned and was cross-compiled. The Linux build passed a headless test on Debian. Desktop testing on Windows 11 and Fedora is still pending.

[Installation and troubleshooting](INSTALL.md) · [Checksums](packages/0.2.0/SHA256SUMS) · [Build from source](docs/development.md)

## Make it yours

Press **Ctrl+T** and choose **Add site**. Drag a shortcut onto another to make a folder, or drop it on an edge to reorder. **Bookmarks** lets you search saved links and pin them. Unpinning a site keeps the original bookmark.

Open **Customize** to choose a wallpaper, local image or solid color. You can set different backgrounds for light and dark mode, match the toolbar accent, add glass tiles or a clock, or hide everything with clean mode. The CSS editor styles the home screen. Each profile keeps its own layout.

[Home screen guide](docs/home.md) · [Upgrading from 0.1.0](INSTALL.md#upgrading-from-010)

## Everyday use

Press **Ctrl+L** to search or enter an address. **Ctrl+T** opens a clean tab with no feed or sponsored tiles. Both extensions start pinned next to the address bar. Firefox's password prompts and login autofill start off so they stay out of Bitwarden's way.

Crust opens the `personal` profile by default. Hold **Shift** while opening Crust on Windows to choose a profile or open a private window. You can also keep work logins separate from personal ones from the command line.

```powershell
.\Crust.exe --profile work
```

```sh
./crust --profile work
```

| Option | What it does |
| --- | --- |
| `--profile NAME` | Create a profile or reopen it with its own bookmarks, cookies and extension settings. |
| `--private` | Open a private window. Check extension permissions separately in `about:addons`. |
| `--addons` | Open the add-ons manager. |
| `--check` | Read the last saved version, activation and signature status of both extensions. |
| `--setup-only` | Download the runtime and prepare a profile. Extensions initialize when Firefox opens. |
| `--choose` | Open the Windows profile chooser. Use this option on its own. |

## How it works

The layout takes inspiration from [Helium](https://github.com/imputnet/helium). Firefox ESR provides the browser window, tabs, rendering engine and extension support. You'll still see Firefox branding in the window and some system menus.

The [installer](src/install.rs) checks the size and SHA-256 digest of every download before placing the runtime in your user directory. The [profile code](src/profile.rs) sets the initial preferences. The [home installer](src/home.rs) supplies local UI files for the two Firefox start pages. Firefox manages bookmarks, and Crust saves pins and appearance settings in your profile.

## License

[MIT](LICENSE) covers Crust's code and styles. See [third-party notices](THIRD-PARTY.txt) for Rust dependencies. Firefox, uBlock Origin and Bitwarden retain their own licenses.
