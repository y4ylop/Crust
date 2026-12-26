# Installing Crust 0.4.1

Choose [Fedora Workstation](#fedora-workstation) or [Windows 11](#windows-11). All four downloads target 64-bit Intel and AMD machines. The [prerelease](https://github.com/y4ylop/Crust/releases/tag/v0.4.1) includes unsigned packages and [SHA-256 checksums](packages/0.4.1/SHA256SUMS). Compare the hash for your file before installing. A checksum can detect file changes. It does not verify the publisher.

## Upgrading from an earlier Crust release

Close all Crust windows. Install the RPM or Windows setup, or extract the standalone archive in a fresh folder. Launch the new copy as the same user with the same profile name. Keep the existing data directory. You can back it up with Crust closed before upgrading.

The launcher refreshes its icons and Home files and keeps existing profiles, extensions and settings. It replaces the original 0.1.0 browser stylesheet only if the file is unchanged. If you edited that stylesheet, merge the [tab and address bar rules](ui/userChrome.css) to enable accent matching on the frame. Open a regular tab with **Ctrl+T**. Look for **Commands** in the top left, or press **Ctrl+Shift+Space**. See [workspaces and shortcuts](docs/home.md#commands-and-workspaces).

## Fedora Workstation

Download the [Fedora RPM](https://github.com/y4ylop/Crust/releases/download/v0.4.1/crust-browser-0.4.1-1.x86_64.rpm). Open a terminal in the download folder.

```sh
sha256sum crust-browser-0.4.1-1.x86_64.rpm
sudo dnf install ./crust-browser-0.4.1-1.x86_64.rpm
```

Start **Crust** from the applications menu or run `crust` as your regular user. Use `crust --choose` to pick or create a profile. The RPM registers Crust as a handler for HTTP and HTTPS. To use it for links from other apps, select Crust under your desktop's **Default Applications → Web**. Desktop links open in the personal profile.

### Without an RPM

Download the [Linux tarball](https://github.com/y4ylop/Crust/releases/download/v0.4.1/Crust-0.4.1-Linux-x86_64.tar.gz). The launcher needs glibc 2.39 or newer, curl, GNU tar, xz and Firefox's desktop libraries including GTK 3, libX11, libXt and D-Bus. Install Zenity for graphical setup and the profile chooser.

```sh
sha256sum Crust-0.4.1-Linux-x86_64.tar.gz
tar -xzf Crust-0.4.1-Linux-x86_64.tar.gz
cd Crust-Linux
./crust
```

For a user-only applications menu entry, run `./install-user.sh` in that folder. It copies the launcher to your data directory and registers the icon and web link handler. Avoid mixing this installation with the RPM. The user entry takes priority. If you need an older glibc, [build locally](docs/development.md#linux).

## Windows 11

Download [Windows setup](https://github.com/y4ylop/Crust/releases/download/v0.4.1/Crust-0.4.1-Windows-x64-Setup.exe). Check the hash in PowerShell from the download folder.

```powershell
Get-FileHash .\Crust-0.4.1-Windows-x64-Setup.exe -Algorithm SHA256
```

Run the installer. It installs under `%LOCALAPPDATA%\Programs\Crust` for your account and creates Start menu shortcuts. The desktop shortcut is optional. To open web links with Crust, choose **Settings → Apps → Default apps → Crust** and assign HTTP and HTTPS. The installer leaves your existing default in place until you change it.

For standalone use, download the [Windows ZIP](https://github.com/y4ylop/Crust/releases/download/v0.4.1/Crust-0.4.1-Windows-x64.zip), check its hash, use **Extract All** and launch `Crust.exe`. This skips desktop registration. Both builds use Windows' built-in `curl.exe`. They are unsigned. Keep Windows protections enabled. You can also [build from source](docs/development.md#windows).

## First launch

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
| Windows | `%LOCALAPPDATA%\CrustBrowser` |
| Linux | `$XDG_DATA_HOME/crust-browser`, normally `~/.local/share/crust-browser` |

The `runtime` folder holds Firefox. Each directory under `profiles` holds one profile, including history, bookmarks and extension data. **Back up Home** saves only your Home layout and appearance.

Use the **Crust** launcher after a Firefox update. It restores the local icons when needed. If a pinned shortcut opens Firefox directly, unpin that shortcut and pin **Crust** from the applications menu. For desktop integration, use the RPM, the Linux user installer or Windows setup. Choose Crust as the default browser in your operating system's settings.

Check **Help → About Crust** for browser updates and `about:addons` for extension updates. Open **Commands → Crust updates** to check the public GitHub releases or opt into a daily check. Crust includes numbered prereleases. Automatic checks start off. With daily checks on, a regular window checks at most once every 24 hours and Home adds an **Update** badge when a newer build is available. Check now works on demand.

Use **Open releases** and install the downloaded update manually. For an existing Fedora RPM installation, download the newer RPM, verify its checksum, close Crust and use `sudo dnf upgrade ./crust-browser-0.4.1-1.x86_64.rpm` when upgrading to this release. If a check fails, open [Releases](https://github.com/y4ylop/Crust/releases) directly. Leave certificate verification enabled.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Setup reports a download or verification error | Check your connection and retry. If verification keeps failing, check for a newer Crust build. Keep the integrity checks on. |
| Incomplete runtime | Close Crust, rename `runtime` to `runtime-old` in the data directory and reopen Crust. Leave `profiles` in place. |
| Missing extension | Confirm the profile and check `about:addons`. Use `--profile trial` to compare a fresh profile. |
| Missing Home controls | Launch the 0.4.1 executable. Select Firefox Home for both windows and new tabs in Firefox settings. See [Home recovery](docs/home.md#saved-data) if the layout is damaged. |
| Toolbar looks wrong after a Firefox update | Close Crust and temporarily rename `userChrome.css` in the profile's `chrome` folder. Try `userContent.css` if the new tab page is affected. |

## Uninstall

Choose another browser for web links first if needed, then close Crust.

- **Fedora RPM** — run `sudo dnf remove crust-browser`.
- **Linux per-user menu entry** — run `./install-user.sh --uninstall` from the extracted folder.
- **Windows setup** — remove Crust under **Settings → Apps → Installed apps**.
- **Standalone** — remove the extracted folder.

These steps leave your runtime and profiles in the data directory. To reclaim the runtime space, remove the `runtime` folder with Crust closed. Deleting `profiles` permanently removes local bookmarks, history and extension data.
