import { PlacesUtils } from "resource://gre/modules/PlacesUtils.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { initial, validate, webURL, accent } from "resource://crust-home/model.mjs";

const toolbarPref = "browser.toolbars.bookmarks.visibility";
const settings = PathUtils.join(PathUtils.profileDir, "crust-home.json");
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
  win.matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => updateAccent(win));
  await load();
  updateAccent(win);
}

function snapshot() {
  return { state: current, revision, bar: Services.prefs.getCharPref(toolbarPref, "never") };
}

async function save(data) {
  if (data.revision !== revision) return { ...snapshot(), stale: true };
  const next = validate({ ...current, ...data.patch });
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
