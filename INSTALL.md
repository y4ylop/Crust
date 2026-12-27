# Installing Crust 0.8.0

Choose [macOS](#macos), [Fedora Workstation](#fedora-workstation) or [Windows 11](#windows-11). The Mac app runs on Intel and Apple silicon. Fedora and Windows require x86-64. The [prerelease](https://github.com/y4ylop/Crust/releases/tag/v0.8.0) includes packages and [SHA-256 checksums](packages/0.8.0/SHA256SUMS). Compare the hash for your file before installing. A checksum can detect file changes. It does not verify the publisher.

## Upgrading from an earlier Crust release

Close all Crust windows. Install the RPM or Windows setup, or extract the standalone archive in a fresh folder. Launch the new copy as the same user with the same profile name. Keep the existing data directory. You can back it up with Crust closed before upgrading.

The launcher refreshes its icons and Home files and keeps existing profiles, extensions and settings. It replaces the original 0.1.0 browser stylesheet only if the file is unchanged. If you edited that stylesheet, merge the [tab and address bar rules](ui/userChrome.css) to enable accent matching on the frame. Open a regular tab with **Ctrl+T**. Look for **Commands** in the top left, or press **Ctrl+Shift+Space**. See [workspaces and shortcuts](docs/home.md#commands-and-workspaces).

**New in 0.8.0.** Press **Alt+Shift+M → Free memory now** to reclaim unused memory without putting tabs to sleep. Cleanup can briefly pause a busy browser. **Save memory** also schedules cleanup when idle. Crust keeps your existing process setting, sleep timer and saved sites. To disable automatic cleanup, select **Firefox defaults** and restart. The manual button remains available. [Memory settings](docs/home.md#sleeping-tabs)

## macOS

1. Download the [Universal Mac ZIP](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-macOS-Universal.zip) and compare the output of `shasum -a 256 ~/Downloads/Crust-0.8.0-macOS-Universal.zip` with [SHA256SUMS](packages/0.8.0/SHA256SUMS).
2. Open the ZIP in Finder. Drag **Crust.app** to Applications and launch it. This preview has an ad hoc signature. It lacks an Apple Developer ID signature and notarization. If Gatekeeper blocks it, keep security protections enabled and use the [local build instructions](docs/development.md#macos) on a development Mac.
3. Choose the extensions you want. Setup downloads Firefox from Mozilla, checks the disk image, mounts it read-only, copies the app to your own Crust folder and ejects the image. Allow a few minutes. Use **Command+T** for Home and **Command+Shift+A** for extensions.
4. For upgrades, quit the browser with **Command+Q**, replace **Crust.app** and reopen it. Use the launcher each time. The running browser can appear as Firefox in the Dock and system menus. This preview does not register a Mac default browser.

| System | Browser on first install | Extensions available at setup |
| --- | --- | --- |
| High Sierra 10.13 and Mojave 10.14 | Firefox ESR 115.47.0 | uBlock Origin 1.77.4 and Bitwarden 2026.11.0 |
| Catalina 10.15 and later, including macOS 27 | Firefox ESR 153.9.0 | uBlock Origin 1.78.0 and Bitwarden 2026.11.2 |

The initial downloads with both extensions total about 171 MB or 189 MB respectively. Crust adds its local configuration to the private Firefox app after verifying the original copy. This changes the bundle's resources and can affect subsequent signature checks. Crust does not modify an existing Firefox installation.

High Sierra and Mojave use older extensions because newer builds require newer Firefox versions. Open folders in regular tabs on these systems. Vertical tabs, native tab groups, split view and custom Home CSS are unavailable. [Mozilla currently plans security updates for ESR 115 through March 2027](https://support.mozilla.org/en-US/kb/firefox-users-macos-1012-1013-1014-moving-to-extended-support). The OS itself is unsupported. Avoid sensitive browsing and use a supported Mac for your vault and accounts.

For the profile chooser, run `/Applications/Crust.app/Contents/MacOS/Crust --choose` in Terminal. Use the same executable with `--check` after quitting to check extension status. Upgrading macOS from 10.13 or 10.14 to a current release starts a separate profile. Export bookmarks and a Home backup before upgrading to transfer them.

## Fedora Workstation

Download the [Fedora RPM](https://github.com/y4ylop/Crust/releases/download/v0.8.0/crust-browser-0.8.0-1.x86_64.rpm). Open a terminal in the download folder.

```sh
sha256sum crust-browser-0.8.0-1.x86_64.rpm
sudo dnf install ./crust-browser-0.8.0-1.x86_64.rpm
```

Start **Crust** from the applications menu or run `crust` as your regular user. Use `crust --choose` to pick or create a profile. The RPM registers Crust as a handler for HTTP and HTTPS. To use it for links from other apps, select Crust under your desktop's **Default Applications → Web**. Desktop links open in the personal profile.

### Without an RPM

Download the [Linux tarball](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-Linux-x86_64.tar.gz). The launcher needs glibc 2.39 or newer, curl, GNU tar, xz and Firefox's desktop libraries including GTK 3, libX11, libXt and D-Bus. Install Zenity for graphical setup and the profile chooser.

```sh
sha256sum Crust-0.8.0-Linux-x86_64.tar.gz
tar -xzf Crust-0.8.0-Linux-x86_64.tar.gz
cd Crust-Linux
./crust
```

For a user-only applications menu entry, run `./install-user.sh` in that folder. It copies the launcher to your data directory and registers the icon and web link handler. Avoid mixing this installation with the RPM. The user entry takes priority. If you need an older glibc, [build locally](docs/development.md#linux).

## Windows 11

Download [Windows setup](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-Windows-x64-Setup.exe). Check the hash in PowerShell from the download folder.

```powershell
Get-FileHash .\Crust-0.8.0-Windows-x64-Setup.exe -Algorithm SHA256
```

Run the installer. It installs under `%LOCALAPPDATA%\Programs\Crust` for your account and creates Start menu shortcuts. The desktop shortcut is optional. To open web links with Crust, choose **Settings → Apps → Default apps → Crust** and assign HTTP and HTTPS. The installer leaves your existing default in place until you change it.

For standalone use, download the [Windows ZIP](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-Windows-x64.zip), check its hash, use **Extract All** and launch `Crust.exe`. This skips desktop registration. Both builds use Windows' built-in `curl.exe`. They are unsigned. Keep Windows protections enabled. You can also [build from source](docs/development.md#windows).

## First launch on Fedora and Windows

1. Choose uBlock Origin, Bitwarden, both or neither. Setup downloads Firefox ESR and your selection from Mozilla. With both selected, allow about 119 MB on Linux or 124 MB on Windows. Unattended setup and Linux without Zenity default to both. To choose explicitly before setup, run e.g. `crust --extensions ublock`.
2. Press **Ctrl+T → Get started → Import browser data**. Choose what to import. Available sources depend on Firefox and the profiles it finds. For Brave or Firefox bookmarks, you can also export HTML from your old browser and use **Bookmarks → Manage → Import and Backup → Import Bookmarks from HTML**. Keep the old profile until you have checked the result.
3. Use **Customize → Crust settings & backups** to turn on session restore, vertical tabs or HTTPS-Only Mode. The [Home guide](docs/home.md) covers pins, tab groups, themes and backup files.

The initial extension choice applies to new profiles sharing this runtime. With Bitwarden selected, Firefox's password prompts and login autofill start off. Otherwise both start on. Manage later changes in the profile's add-ons and password settings.

## Check the extensions

Press **Ctrl+Shift+A**, select **Extensions** and check the add-ons you chose. Check private window access separately. Open each toolbar button to test its popup. Bitwarden may open a welcome tab. Sign in through Bitwarden when ready. Crust never needs your master password.

Close the browser and run `crust --check`, `./crust --check` or `.\Crust.exe --check` depending on your installation. Add `--profile work` for another profile. This reads Firefox's last saved extension status. Test ad blocking and vault autofill separately.

## Files and updates

| System | Data directory |
| --- | --- |
| macOS 10.13 and 10.14 | `~/Library/Application Support/Crust/Legacy` |
| macOS 10.15 and newer | `~/Library/Application Support/Crust/Current` |
| Windows | `%LOCALAPPDATA%\CrustBrowser` |
| Linux | `$XDG_DATA_HOME/crust-browser`, normally `~/.local/share/crust-browser` |

The `runtime` folder holds Firefox. Each directory under `profiles` holds one profile, including history, bookmarks and extension data. **Back up Home** saves only your Home layout and appearance.

Use the **Crust** launcher after a Firefox update. It restores the local icons when needed. If a pinned shortcut opens Firefox directly, unpin that shortcut and pin **Crust** from the applications menu. For desktop integration, use the RPM, the Linux user installer or Windows setup. On Fedora or Windows, choose Crust as the default browser in your operating system’s settings.

Check **Help → About Crust** (the application menu on Mac) for browser updates and `about:addons` for extension updates. Open **Commands → Crust updates** to check the public GitHub releases or opt into a daily check. Crust includes numbered prereleases. Automatic checks start off. With daily checks on, a regular window checks at most once every 24 hours and Home adds an **Update** badge when a newer build is available. Check now works on demand.

Use **Open releases** and install the downloaded update manually. For an existing Fedora RPM installation, download the newer RPM, verify its checksum, close Crust and use `sudo dnf upgrade ./crust-browser-0.8.0-1.x86_64.rpm` when upgrading to this release. If a check fails, open [Releases](https://github.com/y4ylop/Crust/releases) directly. Leave certificate verification enabled.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Setup reports a download or verification error | Check your connection and retry. If verification keeps failing, check for a newer Crust build. Keep the integrity checks on. |
| Incomplete runtime | Close Crust, rename `runtime` to `runtime-old` in the data directory and reopen Crust. Leave `profiles` in place. |
| Missing extension | Confirm the profile and check `about:addons`. Use `--profile trial` to compare a fresh profile. |
| Missing Home controls | Launch the 0.8.0 executable. Select Firefox Home for both windows and new tabs in Firefox settings. See [Home recovery](docs/home.md#saved-data) if the layout is damaged. |
| Toolbar looks wrong after a Firefox update | Close Crust and temporarily rename `userChrome.css` in the profile's `chrome` folder. Try `userContent.css` if the new tab page is affected. |

## Uninstall

Choose another browser for web links first if needed, then close Crust.

- **Fedora RPM** — run `sudo dnf remove crust-browser`.
- **Linux per-user menu entry** — run `./install-user.sh --uninstall` from the extracted folder.
- **macOS** — move Crust.app from Applications to the Trash.
- **Windows setup** — remove Crust under **Settings → Apps → Installed apps**.
- **Standalone** — remove the extracted folder.

These steps leave your runtime and profiles in the data directory. To reclaim the runtime space, remove the `runtime` folder with Crust closed. Deleting `profiles` permanently removes local bookmarks, history and extension data.
