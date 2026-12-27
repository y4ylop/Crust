<img src="ui/crust.svg" width="72" height="72" alt="Crust">

# Crust

Crust pairs a small Rust launcher with Firefox ESR. You get a compact toolbar, a home page you can build yourself and separate profiles for work and personal browsing. Full [uBlock Origin](https://addons.mozilla.org/firefox/addon/ublock-origin/) and [Bitwarden](https://addons.mozilla.org/firefox/addon/bitwarden-password-manager/) are selected by default.

![Crust Home with the Tide wallpaper, a clock and four pinned sites](docs/home.png)

## Try 0.8.0

| Desktop | Installer | Standalone |
| --- | --- | --- |
| Fedora Workstation x86-64 | [RPM](https://github.com/y4ylop/Crust/releases/download/v0.8.0/crust-browser-0.8.0-1.x86_64.rpm) | [Linux tarball](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-Linux-x86_64.tar.gz) |
| macOS 10.13 or later | [Installation guide](INSTALL.md#macos) | [Universal ZIP for Intel and Apple silicon](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-macOS-Universal.zip) |
| Windows 11 x64 | [Windows setup](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-Windows-x64-Setup.exe) | [Windows ZIP](https://github.com/y4ylop/Crust/releases/download/v0.8.0/Crust-0.8.0-Windows-x64.zip) |

On Fedora, open a terminal in the download folder and run `sudo dnf install ./crust-browser-0.8.0-1.x86_64.rpm`. On Windows, run the installer for your account. On a Mac, unzip the download and move **Crust.app** to Applications. Open **Crust** from the applications menu. First launch downloads a separate Firefox runtime and the extensions you choose from Mozilla. Allow up to 190 MB on a Mac or 125 MB on Windows and Linux with both selected.

**Prerelease.** The Mac app has an ad hoc signature and no Apple notarization. Gatekeeper may block it. The Windows and Linux packages are unsigned. Both ESR generations were tested headlessly on Debian. The [Mac checks](https://github.com/y4ylop/Crust/actions/workflows/macos.yml) exercise the packaged launcher on hosted machines. Interactive desktop testing is pending.

[Install or upgrade](INSTALL.md) · [Checksums](packages/0.8.0/SHA256SUMS) · [Build from source](docs/development.md) · [Roadmap](docs/roadmap.md) · [Releases](https://github.com/y4ylop/Crust/releases)

## Memory use

Press **Alt+Shift+M → Free memory now** to ask the browser to release unused memory across windows. Your tabs stay loaded. **Process monitor** shows live memory and CPU use.

With **Save memory**, Crust runs a cleanup when browsing goes quiet after startup. It can run again after you close or sleep several tabs. Crust starts web processes on demand, keeps site isolation on and skips the hidden Firefox feed on supported Home pages. A new site may take longer to open. Cleanup can cause a brief pause, and busy sites may use more CPU.

After five idle minutes, eligible background tabs go to sleep. They stay in the tab bar and reload when selected. **Pin pages with unsaved work** to keep them awake. Press **Alt+Shift+M** or open **Commands → Sleeping tabs** to change the timer or turn it off. Crust keeps your previous timer choice.

To keep your mail or chat site running, open it and press **Alt+Shift+M → Keep awake**. This saves the exact hostname across workspaces in your current profile.

With both extensions active, 0.8.0 used **13.5% less RAM on Home** and **11.5% less on one local page** than 0.7.0 after two idle minutes. These are medians from three headless Linux runs. Firefox without extensions used less in both cases.

[Memory measurements and test instructions](docs/memory.md) · [Which tabs stay awake](docs/home.md#sleeping-tabs)

## Mac preview

One app selects the Firefox ESR release and extension versions for your Mac. High Sierra and Mojave use ESR 115. Catalina and later use ESR 153. Use **Command+T** for Home and click **Commands** for the shortcuts and workspace tools.

**On 10.13 and 10.14**, folders open in separate tabs. Vertical tabs, split view, tab groups and custom Home CSS need the current engine. [Mozilla plans ESR 115 security fixes through March 2027](https://support.mozilla.org/en-US/kb/firefox-users-macos-1012-1013-1014-moving-to-extended-support). These operating systems no longer get routine security updates. Avoid sensitive browsing on them.

## Browser icons

Look for the Crust icon on new tabs, in Settings and beside built-in addresses. Private tabs have a purple mask on the icon. **Help → About Crust** shows the launcher version above the Firefox runtime details. Websites keep their own titles and icons.

<img src="docs/private.png" width="550" alt="Private window with the masked Crust icon on the tab and start page">

## Find a tab or run a command

Press **Ctrl+Shift+Space** in a regular window, or click **Commands** on Home. Type part of a site, tab title, workspace name or command. Select a result with the arrow keys and press Enter.

<img src="docs/commands.png" width="460" alt="Crust command palette with workspace, focus, sleep and privacy controls">

| Default shortcut | Action |
| --- | --- |
| Alt+Shift+W | Create, rename or switch workspaces. Move a regular web tab to another open workspace. |
| Alt+Shift+N | Cycle through workspaces. |
| Alt+Shift+F | Hide tabs, bookmarks bar and sidebar for focused reading. Press Esc to return. |
| Alt+Shift+M | Manage sleeping tabs, keep sites awake or open Process monitor. |
| Alt+Shift+P | See a seven-day summary of Firefox protection events. |

Each workspace is a named window in the current profile. Logins and bookmarks stay shared. Turn on session restore to reopen workspaces together. To separate accounts, use profiles. Private windows stay out of Commands.

Change or disable any Crust shortcut under **Commands → Keyboard shortcuts**. See the [guide to workspaces and commands](docs/home.md#commands-and-workspaces) for details.

## Bring your browser with you

Open a regular tab with **Ctrl+T**. Choose **Get started** on a fresh profile or **Customize → Crust settings & backups** anytime.

- **Import browser data** opens Firefox's importer. If it doesn't list your browser, export your bookmarks as HTML and import them through **Bookmarks → Manage**.
- **Vertical tabs** moves the tab strip to the sidebar. **Open previous tabs at startup** brings your session back next time.
- **HTTPS-Only Mode** and shortcuts to privacy settings, extensions and Firefox Sync are in the same panel.
- **Back up Home** saves pins, folders and appearance. **Export theme** leaves out the pins. Both files can include your photos and CSS.

![Crust settings on a new tab](docs/settings.png)

## Pin sites and open them together

Choose **Add site** or pin a link from **Bookmarks**. Drag one tile onto another to create a folder. Drop it near an edge to reorder. Open a folder to launch the whole set as a named tab group. A folder with two sites can open them side by side.

Under **Customize**, set a solid color or wallpaper, match the toolbar accent, add a clock or switch to clean mode. You can set light and dark backgrounds separately or write local CSS. See the [Home guide](docs/home.md).

## Profiles and shortcuts

Crust starts in `personal`. Use **Crust profiles** in the Windows Start menu or **Choose profile** in the Linux launcher menu. On macOS, use `/Applications/Crust.app/Contents/MacOS/Crust --choose`. For a named profile, run `crust --profile work` on Fedora or `.\Crust.exe --profile work` in the Windows program folder.

| Option | What it does |
| --- | --- |
| `--choose` | Open the profile picker. Use this on its own. On Windows you can also hold Shift at launch. |
| `--profile NAME` | Create or reopen a separate set of bookmarks, history, cookies, pins and extension settings. |
| `--private` | Open a private window. Review private browsing permissions in `about:addons`. |
| `--extensions both\|ublock\|bitwarden\|none` | Choose the initial extensions when installing the runtime. |
| `--addons` | Open the add-ons manager. |
| `--check` | Show the last saved activation and signature status for the selected profile. |
| `--setup-only` | Prepare the runtime and profile without starting Firefox. Defaults to both extensions. |

## How it works

The layout takes inspiration from [Helium](https://github.com/imputnet/helium). Firefox ESR provides the browser window, networking, rendering, tabs and extension support. Crust keeps its own copy and leaves existing Firefox profiles alone. Firefox still appears in runtime settings, Mozilla services and update notices. System tools and pinned shortcuts can also show the original Firefox name or icon.

<img src="docs/about.png" width="480" alt="About Crust with separate launcher and Firefox runtime versions">

The [Rust installer](src/install.rs) checks each download's size and SHA-256 digest. The [profile code](src/profile.rs) seeds preferences once. The [Home installer](src/home.rs) supplies the local UI for the two start pages. Firefox manages bookmarks. Crust saves pins and appearance in the active profile. Under **Commands → Crust updates**, check now or opt into daily notifications for new releases. Installation is manual.

## License

[MIT](LICENSE) covers Crust's code and styles. See [third-party notices](THIRD-PARTY.txt) for Rust dependencies. Firefox, uBlock Origin and Bitwarden retain their own licenses.
