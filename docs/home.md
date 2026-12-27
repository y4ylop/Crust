# Crust Home

Press **Ctrl+T** or **Command+T** on a Mac in a regular Crust window. A new profile opens on Dunes with an empty row. You choose every site in that row. Private windows keep Firefox's private start page.

On High Sierra and Mojave, use **Open all tabs** for folders. The legacy engine lacks tab groups, split view and vertical tabs. Home uses the built-in styles on these systems. Other Mac releases use the current engine. On a Mac, Alt is Option. The Crust command shortcut uses Control, Shift and Space.

## Commands and workspaces

Choose **Commands** on Home or press **Ctrl+Shift+Space** in any regular browser window. Search for a command, tab title, site host or workspace. Type multiple words to narrow the results. Use ↑ and ↓ to move, Enter to open and Esc to close. The palette displays up to 100 matches and searches locally.

### Workspaces

1. Press **Alt+Shift+W**, enter a name like Study and choose **Rename current**.
2. Enter another name, such as Personal, and choose **Create**. A new window opens with its own tabs. **Alt+Shift+N** cycles through the open workspaces.
3. To move the current web page, open Workspaces from that tab and choose **Move tab** next to the destination. This appears for a single unpinned HTTP or HTTPS tab outside a group or split view, with at least one other visible tab left in the source window.
4. For session restore, choose **Customize → Crust settings & backups → Open previous tabs at startup**. Quit the browser with the workspaces open. Firefox restores the names with the windows. Closing a workspace individually closes that window. Use Firefox's recently closed windows list to recover it when available.

Workspaces share cookies, logins, history, extensions and Home settings within a profile. Use a separate profile for separate accounts. Private windows are excluded from these tools.

### Shortcuts and focus

Choose **Commands → Keyboard shortcuts** to reassign or disable the six Crust shortcuts. Pick from the available key combinations. To reuse one, first set its current action to **Off**. **Reset shortcuts** restores the defaults. These preferences apply to the current profile. If your desktop intercepts a shortcut, use the Commands button and pick another.

**Alt+Shift+F** toggles focus mode in the current window. It hides the tab strip, bookmarks bar and sidebar while keeping the address bar and site controls accessible. Press Esc or choose **Exit focus** to restore the layout.

### Sleeping tabs

Open **Commands → Sleeping tabs** or press **Alt+Shift+M**. You can control process startup and the sleep timer independently.

- **Process startup** defaults to **Save memory**. Crust skips the hidden new tab and starts web processes on demand. It limits the ordinary process pool for each isolated site to two when Firefox's default is higher. When Crust recognizes the built-in start page, it skips rendering the Firefox feed beneath Home. It also gives temporary JavaScript objects less room to accumulate between collections. New sites can take longer to open, busy tabs on the same site can compete with one another, and script-heavy sites may use more CPU. Choose **Firefox defaults** and restart Crust to undo these changes.
- **Sleep inactive tabs after** defaults to **5 minutes** across regular workspaces. Choose 5, 10, 15, 30, 60 or 120 minutes, or **Off**. Crust preserves a previously saved choice, including Off. It checks once a minute, so allow up to an extra minute. Changing the timer or restarting the browser gives every tab a fresh interval.

Sleeping tabs keep their place in the tab bar and reload when selected. Crust skips private windows, pinned tabs, selected tabs, split views, active media and calls it can detect, loading pages, dialogs, unload warnings and saved form data. Automatic checks also skip pages where Firefox has recorded an interaction. **Sleep background tabs** checks this workspace immediately and allows previously interacted-with pages to sleep after the other checks pass.

#### Free unused memory

Choose **Free memory now** to run one cleanup across the browser. It keeps tabs loaded and works with either process setting, even when the sleep timer is off. Wait for **Memory cleanup finished** before comparing usage in **Process monitor**. The amount freed depends on what the browser can reuse. A busy page may pause briefly, and rebuilding caches can take CPU time.

With **Save memory**, this development build checks once after 18 seconds on an untouched launch. If you start browsing or a tab is busy, Crust falls back to its usual check once a minute after 45 seconds without detected input. It defers cleanup while a private window or this panel is open, during detected playback or calls, or while tabs are loading. It can run again once at least four loaded tabs have closed or gone to sleep and ten minutes have passed since cleanup. All workspaces share these limits. Keeping Crust open on an idle page does not trigger repeated cleanups.

#### Keep a site awake

Visit the site in a regular tab, press **Alt+Shift+M** and choose **Keep awake** next to its name. Crust skips all tabs on that exact host during automatic and manual sleep. For example, saving `mail.example.org` covers every path on that host, including across different ports and both HTTP and HTTPS. It leaves `example.org` and `calendar.example.org` unchanged.

Crust stores the hostname in your current profile. The rule applies across regular workspaces and survives a restart. To delete it, choose **Remove** next to the site. You can also open **Other saved sites** after closing the original tab. This setting cannot prevent a site from timing out or Firefox from unloading a tab under severe memory pressure.

#### Check memory use

Choose **Process monitor** in Sleeping tabs or search for it in Commands. Crust opens the built-in `about:processes` page. Several tabs can share one process. Save your work before closing any tabs or processes there.

A site may keep unsaved work in memory without reporting it to Firefox. Pin ongoing work or turn the timer off. Save edits before choosing **Sleep background tabs**. See the memory test in the repository for what changes with different workloads.

### Privacy dashboard

**Alt+Shift+P** shows protection events recorded by Firefox for the last seven UTC dates, including today. Counts combine all regular workspaces in the current profile. They count events, so several may come from a single site. Check uBlock Origin's popup for its own statistics. The dashboard reads Firefox's local totals and displays the current tracking protection and HTTPS-Only settings.

### Crust updates

Choose **Commands → Crust updates → Check now** to look for a newer numbered release, including previews. **Daily** opts this profile into automatic notifications. The check asks GitHub for the project's public releases without cookies or a referrer. It sends no tab titles, URLs or workspace names. **Open releases** takes you to the project's download page. You choose which update to install.

## Sites and folders

Select **Add site** and enter a web address. You can leave the name empty to use the host name. Select **Also bookmark this site** to save a copy in the bookmarks toolbar. A site without a cached icon gets a letter tile.

- **Move a tile** by dragging it to the left or right edge of another tile.
- **Make a folder** by dropping one site in the center of another. Name the folder and choose **Rename**. Drag more sites onto it or open it and select **Add site**.
- **Edit a site** with the three-dot button or by right-clicking the tile. Change the name, address, position or folder. **Unpin** removes only the shortcut.
- **Move out** returns one site to the top level. **Ungroup** returns every site in that folder to the top level. Empty folders disappear.

### Open a set of tabs

Open a pinned folder and choose **Open as tab group**. Crust opens up to 20 links together in a new group named after the folder. For a folder with exactly two sites, **Open side by side** opens them in Firefox's split view. The folder remains on Home when you close the tabs. Editing the open group leaves the saved folder alone.

## Bookmarks

Press **Ctrl+D** on a website or choose **Bookmarks → Add bookmark** on the home screen. Open **Bookmarks** to see up to 100 recent web links. Search by title or address, then choose **Pin to home**. **Manage** opens Firefox's full library with folders, editing, deletion and import tools.

Pins and bookmarks are independent copies. Renaming a pin leaves the bookmark title alone. Under **Customize → Bookmarks bar**, choose **Hidden**, **New tab only** or **Always**.

## Appearance

Open **Customize** in the bottom-right corner. Changes are saved in the current profile. The following switches start off.

| Setting | What it does |
| --- | --- |
| Follow system theme | Choose **Day** and **Night** to preview and change each background. Close the panel to resume the system setting. With this switch off, Crust uses Day. |
| Match accents to background | Pick up the background color in the controls, active tab and address bar focus ring. |
| Glass tiles | Give shortcuts a translucent, blurred background. |
| Clean mode | Hide the logo, clock and pins. Use the faint Customize button to bring them back. |
| Show clock | Replace the logo with local time. Choose a typeface and system, 12-hour or 24-hour time. |

Pick Dunes, Tide or Dusk, a solid swatch, or the color picker. **My image** accepts a JPEG, PNG or WebP up to 25 MB. Crust saves a local JPEG copy with a maximum long edge of 2,560 pixels. Choosing another background for that slot replaces the copy. Your original file stays untouched.

## Custom CSS

Expand **Customize → Custom CSS**, paste a rule and choose **Apply**. This example gives the shortcuts round icons and slightly larger labels.

```css
.tile { border-radius: 50%; }
.label { font-size: 13px; font-weight: 600; }
```

You can also style `.brand`, `.pins`, `.clock`, `.home` and `.wallpaper`. **Clear CSS** restores the built-in styles. The editor accepts local rules up to 16,000 characters. It excludes at-rules, external resources, variables, comments, escapes and selectors that reach outside the home surface. The Customize controls remain accessible.

To style the browser frame, close Crust and back up the profile's `chrome/userChrome.css` before editing it. The active tab and URL focus styles use `--crust-accent`. Preserve those declarations to keep color matching. See [profile locations](../INSTALL.md#files-and-updates).

## Browser settings and backups

Choose **Customize → Crust settings & backups**. New profiles also have a skippable **Get started** button. The import wizard, privacy controls, extensions and Firefox Sync open in Firefox. You can switch the tab strip to vertical, restore previous tabs at startup and turn on HTTPS-Only Mode here. These controls affect the current profile.

- **Export theme** downloads `Crust-Theme.json` with your day and night wallpapers, local CSS, clock and appearance settings. It leaves pinned sites and folders out.
- **Back up Home** downloads `Crust-Home.json` with the same settings plus pins and folders. Both downloads are plain JSON and can contain personal images. Neither contains your Firefox bookmarks, browser preferences, history, passwords or extension data.
- **Import file** checks a Crust JSON file before asking you to apply it. A theme keeps your current pins. A Home backup replaces them. Only import files you trust.
- **Reset Home** returns this profile's Home screen to its initial state. **Restore previous Home** brings back the snapshot taken before the most recent import, reset or restore. This replaces any changes you made since then. Export your current version first if you want to keep both.

## Saved data

Crust stores the homepage layout and wallpaper copies in `profiles/NAME/crust-home.json` under the Crust data directory. The one-step undo copy is `crust-home.previous.json` in the same directory. Both can contain personal links and images. Firefox manages bookmarks separately. To reset just the home screen, close the browser, rename that file to `crust-home.backup` and reopen Crust. Restore the backup with the browser closed to get the layout back.
