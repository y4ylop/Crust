import { PlacesUtils } from "resource://gre/modules/PlacesUtils.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { initial, validate, webURL, accent } from "resource://crust-home/model.mjs";
import { version } from "resource://crust-home/Assets.sys.mjs";
import { newer } from "resource://crust-home/updates.mjs";

const toolbarPref = "browser.toolbars.bookmarks.visibility";
const settings = PathUtils.join(PathUtils.profileDir, "crust-home.json");
const previous = PathUtils.join(PathUtils.profileDir, "crust-home.previous.json");
const prefs = Services.prefs;
const welcomePref = "crust.welcome.pending";
const pages = new Set();
let current, loading, revision = 0, queue = Promise.resolve();

async function load() {
  if (current) return current;
  loading ??= IOUtils.exists(settings).then(async present => {
    current = present ? validate(await IOUtils.readJSON(settings)) : initial();
    return current;
  });
  return loading;
}

function updateAccent(win) {
  if (!current || !win || win.closed || PrivateBrowsingUtils.isWindowPrivate(win)) return;
  const dark = win.matchMedia("(prefers-color-scheme: dark)").matches;
  const style = win.document.documentElement.style;
  if (current.match) {
    const bg = current.auto && dark ? current.night : current.day;
    style.setProperty("--crust-accent", accent(bg, dark));
  } else {
    style.removeProperty("--crust-accent");
  }
}

export async function watchWindow(win) {
  if (PrivateBrowsingUtils.isWindowPrivate(win)) return;
  try {
    const { attach } = ChromeUtils.importESModule("resource://crust-home/Desktop.sys.mjs");
    attach(win);
  } catch (error) { console.error("Crust controls unavailable", error); }
  win.matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => updateAccent(win));
  await load();
  updateAccent(win);
}

const latestKey = "crust.updates.latest";
const available = () => newer(prefs.getStringPref(latestKey, ""), version);
prefs.addObserver(latestKey, () => {
  for (const page of pages) if (page.allowed()) page.sendAsyncMessage("UpdateBadge", available());
});

function snapshot() {
  const tabs = Services.wm.getMostRecentWindow("navigator:browser")?.gBrowser;
  return {
    state: current, revision, updateAvailable: available(),
    groups: !!tabs?.addTabGroup,
    splitView: !!tabs?.addTabSplitView && prefs.getBoolPref("browser.tabs.splitView.enabled", false),
    welcome: prefs.getBoolPref(welcomePref, false),
    bar: prefs.getCharPref(toolbarPref, "never"),
  };
}

async function save(data) {
  if (data.revision !== revision) return { ...snapshot(), stale: true };
  const next = validate({ ...current, ...data.patch });
  if (data.backup === true) {
    await IOUtils.writeJSON(previous, current, { tmpPath: previous + ".tmp" });
  }
  await IOUtils.writeJSON(settings, next, { tmpPath: settings + ".tmp" });
  current = next;
  revision++;
  for (const win of Services.wm.getEnumerator("navigator:browser")) updateAccent(win);
  for (const page of pages) {
    if (page.allowed()) page.sendAsyncMessage("Changed", { patch: data.patch, revision });
  }
  return { revision };
}

async function bookmarks(filter) {
  const rows = filter ? await PlacesUtils.bookmarks.search(filter.slice(0, 200))
    : await PlacesUtils.bookmarks.getRecent(100);
  const result = [];
  for (const row of rows) {
    if (!row.url || !["http:", "https:"].includes(row.url.protocol)) continue;
    try {
      const url = webURL(row.url.href);
      result.push({ url, title: (row.title || row.url.hostname).slice(0, 100) });
    } catch { continue; }
    if (result.length === 100) break;
  }
  return result;
}

export class CrustHomeParent extends JSWindowActorParent {
  allowed() {
    const actor = this.manager;
    return actor && actor.browsingContext === actor.browsingContext.top &&
      ["about:home", "about:newtab"].includes(actor.documentURI.spec) &&
      actor.documentPrincipal.originNoSuffix === actor.documentURI.spec &&
      !actor.documentPrincipal.originAttributes.privateBrowsingId;
  }

  didDestroy() {
    pages.delete(this);
  }

  async receiveMessage({ name, data }) {
    if (!this.allowed()) throw new Error("Unrecognized home page");
    switch (name) {
      case "Load":
        await load();
        if (this.allowed()) pages.add(this);
        return snapshot();
      case "Save": {
        // Serialize writes across tabs and reject stale edits rather than
        // silently overwriting changes made in another window.
        const result = queue.then(() => save(data));
        queue = result.catch(() => {});
        return result;
      }
      case "Icons": {
        // Only request favicons for saved pins. Never send the list to an icon service.
        const icons = [];
        for (const item of current.tiles) {
          if (item.items) continue;
          try {
            const icon = await PlacesUtils.favicons.getFaviconForPage(Services.io.newURI(item.url), 48);
            if (icon?.rawData.length) icons.push(item.url);
          } catch { /* A new pin may have no history. */ }
        }
        return icons;
      }
      case "Dismiss":
        prefs.setBoolPref(welcomePref, false);
        for (const page of pages) if (page.allowed()) page.sendAsyncMessage("Dismiss");
        return true;
      case "Previous":
        return validate(await IOUtils.readJSON(previous));
      case "Panel": {
        const context = this.browsingContext;
        const win = context.topChromeWindow;
        if (win.gBrowser.selectedBrowser !== context.embedderElement) return false;
        const { openPanel } = ChromeUtils.importESModule("resource://crust-home/Desktop.sys.mjs");
        return openPanel(win, data);
      }
      case "Browser":
        return {
          canUseVertical: prefs.getDefaultBranch("").getPrefType("sidebar.verticalTabs") === prefs.PREF_BOOL,
          session: prefs.getIntPref("browser.startup.page", 1) === 3,
          vertical: prefs.getBoolPref("sidebar.verticalTabs", false),
          https: prefs.getBoolPref("dom.security.https_only_mode", false),
          undo: await IOUtils.exists(previous),
        };
      case "Toggle": {
        if (typeof data.value !== "boolean") throw new Error("Invalid preference");
        switch (data.id) {
          case "session":
            prefs.setIntPref("browser.startup.page", data.value ? 3 : 1);
            break;
          case "vertical": {
            const key = "sidebar.visibility";
            const saved = "crust.previousSidebar";
            if (data.value && !prefs.getBoolPref("sidebar.verticalTabs", false)) {
              prefs.setCharPref(saved, prefs.getCharPref(key, "hide-sidebar"));
              prefs.setCharPref(key, "always-show");
            }
            prefs.setBoolPref("sidebar.verticalTabs", data.value);
            if (!data.value && prefs.prefHasUserValue(saved)) {
              prefs.setCharPref(key, prefs.getCharPref(saved));
              prefs.clearUserPref(saved);
            }
            break;
          }
          case "https":
            prefs.setBoolPref("dom.security.https_only_mode", data.value);
            break;
          default: throw new Error("Invalid preference");
        }
        return true;
      }
      case "OpenFolder": {
        // Resolve a current folder here. Never accept a list of URLs from content.
        const win = this.browsingContext.topChromeWindow;
        const browser = win.gBrowser;
        const folder = current.tiles.find(tile => tile.id === data.id && tile.items);
        if (data.revision !== revision || !folder || folder.items.length > 20 ||
            browser.selectedBrowser !== this.browsingContext.embedderElement) {
          return "Reopen this folder and try again.";
        }
        if (data.split && (folder.items.length !== 2 || !browser.addTabSplitView ||
            !prefs.getBoolPref("browser.tabs.splitView.enabled", false))) {
          return "Split view is unavailable. Try opening a tab group.";
        }
        const tabs = folder.items.map(site => browser.addTab(webURL(site.url), {
          triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}),
          allowInheritPrincipal: false, inBackground: true,
        }));
        if (data.split) browser.addTabSplitView(tabs);
        else browser.addTabGroup?.(tabs, { label: folder.title });
        browser.selectedTab = tabs[0];
        return null;
      }
      case "Open": {
        const win = this.browsingContext.topChromeWindow;
        switch (data) {
          case "import": win.openPreferences("general-migrate"); break;
          case "privacy": win.openPreferences("panePrivacy"); break;
          case "general": win.openPreferences("paneGeneral"); break;
          case "sync": win.openPreferences("paneSync"); break;
          case "addons": win.openTrustedLinkIn("about:addons", "tab"); break;
          default: throw new Error("Unknown settings page");
        }
        return true;
      }
      case "ToolbarMode":
        return Services.prefs.getCharPref(toolbarPref, "never");
      case "Toolbar":
        if (!["never", "newtab", "always"].includes(data)) throw new Error("Invalid toolbar mode");
        Services.prefs.setCharPref(toolbarPref, data);
        for (const win of Services.wm.getEnumerator("navigator:browser")) {
          const bar = win.document.getElementById("PersonalToolbar");
          if (bar) win.setToolbarVisibility(bar, data, false);
        }
        return data;
      case "Bookmarks":
        return bookmarks(data);
      case "Bookmark": {
        const url = webURL(data.url);
        if (!await PlacesUtils.bookmarks.fetch({ url })) {
          await PlacesUtils.bookmarks.insert({
            parentGuid: PlacesUtils.bookmarks.toolbarGuid, url, title: data.title.slice(0, 100),
          });
        }
        return true;
      }
      case "Library":
        this.browsingContext.topChromeWindow.PlacesCommandHook.showPlacesOrganizer("AllBookmarks");
        return true;
      default:
        throw new Error("Unknown home command");
    }
  }
}
