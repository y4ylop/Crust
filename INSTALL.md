# Installing Crust

Choose [Windows 11](#windows-11) or [Fedora Workstation](#fedora-workstation). Both packages target 64-bit Intel and AMD machines. For a local build, see [Building Crust](docs/development.md).

Crust needs an internet connection the first time you open it. It downloads Firefox ESR and both extensions from Mozilla, verifies the files and creates a profile named `personal`. Keep opening the Crust launcher for subsequent sessions.

## Upgrading from 0.1.0

Close every Crust window. Extract the new package into a fresh directory and launch the new executable. Use the same profile name as before. Do not delete your data directory or reinstall Firefox.

Open a regular tab with **Ctrl+T**. Look for **Add site** in the center, **Bookmarks** at the top right and **Customize** at the bottom right. See the [home screen guide](docs/home.md) for pins, folders, backgrounds and CSS.

The launcher updates its own files in the private runtime. It replaces the original 0.1.0 browser stylesheet only when the file is unchanged. If you edited that stylesheet, merge the [new tab and address bar rules](ui/userChrome.css) by hand to enable accent matching on the frame. The home screen still works with your existing theme.

## Windows 11

1. Download the [Windows ZIP](packages/0.2.0/Crust-0.2.0-Windows-x64.zip?raw=1). If GitHub shows a file page, select **Download raw file**.
2. In File Explorer, right-click the ZIP and choose **Extract All**. Keep the extracted folder somewhere convenient.
3. Open the `Crust-Windows` folder and double-click `Crust.exe`. Setup uses Windows' built-in `curl.exe` to download roughly 124 MB. The browser opens when setup finishes.
4. [Check the extensions](#check-the-extensions) before signing in.

This preview has no Windows code signature. Keep Windows security protections enabled. If Windows blocks the executable, you can [build it from source](docs/development.md#windows) instead.

To check the ZIP before extracting it, open PowerShell in the download folder and compare the resulting hash with [SHA256SUMS](packages/0.2.0/SHA256SUMS).

```powershell
Get-FileHash .\Crust-0.2.0-Windows-x64.zip -Algorithm SHA256
```

## Fedora Workstation

The packaged launcher needs glibc 2.39 or newer, `curl`, GNU tar, `xz` and Firefox's desktop libraries, including GTK 3, libX11, libXt and D-Bus. Run Crust as your regular user.

1. Download the [Linux tarball](packages/0.2.0/Crust-0.2.0-Linux-x86_64.tar.gz?raw=1). If GitHub shows a file page, select **Download raw file**.
2. Open a terminal in the download folder. Compare the hash with [SHA256SUMS](packages/0.2.0/SHA256SUMS).

   ```sh
   sha256sum Crust-0.2.0-Linux-x86_64.tar.gz
   ```

3. Extract the archive and start Crust. Setup downloads roughly 119 MB.

   ```sh
   tar -xzf Crust-0.2.0-Linux-x86_64.tar.gz
   cd Crust-Linux
   ./crust
   ```

If your system has an older glibc, [build the launcher locally](docs/development.md#linux) instead of replacing system libraries.

## Check the extensions

Press **Ctrl+Shift+A**, choose **Extensions** and confirm that **uBlock Origin** and **Bitwarden Password Manager** are enabled. Open each toolbar button to check its popup. Bitwarden may open a welcome tab. Sign in through Bitwarden when you're ready. Crust never needs your master password.

If you use private windows, open each extension's details and check its private browsing permission. You can disable or remove either extension in this same menu.

To check a profile from the command line, close its browser window first. From the extracted folder, run `.\Crust.exe --check` in PowerShell or `./crust --check` on Linux. Add `--profile work` to check a different profile. The command reads the last status Firefox saved. It does not test ad blocking or vault autofill.

## Files and updates

| System | Crust data directory |
| --- | --- |
| Windows | `%LOCALAPPDATA%\CrustBrowser` |
| Linux | `$XDG_DATA_HOME/crust-browser`, normally `~/.local/share/crust-browser` |

The `runtime` subfolder holds Firefox. Each folder under `profiles` holds a separate browser profile, including bookmarks, history and extension data.

Check **Help → About Firefox** for browser updates and `about:addons` for extension updates. The launcher has no auto-updater. To update Crust, close the browser and replace the launcher with the newer build. Existing profiles keep their bookmarks, preferences and manual stylesheet edits.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Setup reports a download or verification error | Check your connection and retry. If verification keeps failing, compare the pinned version in [the installer](src/install.rs) with the latest Crust build. Keep the integrity checks enabled. |
| The launcher reports an incomplete runtime | Close Crust. In the data directory, rename `runtime` to `runtime-old` and run Crust again. Leave `profiles` in place. |
| An extension is missing | Confirm that you launched Crust and selected the intended profile. Check `about:addons`. Try `--profile trial` to compare a fresh profile without touching your existing data. |
| The new tab page is missing | Confirm you started the 0.2.0 launcher. Check that Firefox Home is selected under Settings → Home for both new tabs and new windows. Close Crust and see [how to reset the home layout](docs/home.md#saved-data) if the settings file is damaged. |
| The toolbar looks wrong after a Firefox update | Close Crust and temporarily rename `userChrome.css` in the affected profile's `chrome` folder. Rename `userContent.css` if the new tab page is affected. |

## Uninstall

Close all Crust windows. Remove the extracted launcher folder and the `runtime` subfolder from the data directory. Keep `profiles` if you might return. Deleting it permanently removes local bookmarks, history and extension data.
