# Crust Home

Press **Ctrl+T** in a regular Crust window. A new profile opens on Dunes with an empty row. You choose every site in that row. Private windows keep Firefox's private start page.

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
