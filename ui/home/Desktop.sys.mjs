// One controller per normal browser window. Nothing from this module runs in
// web pages. Workspace names travel with Firefox's own window session state.
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { IdleCleanup, busyWindow } from "resource://crust-home/idle.mjs";
import { newer, due, checkReleases } from "resource://crust-home/updates.mjs";
import { desktop, version } from "resource://crust-home/Assets.sys.mjs";
import {
  actions, choices, bindings, shortcut, matches, workspaceName,
  sleepReason, sleepMinutes, defaultSleepMinutes, sessionGuard, intervals, breakdown, webHost, awakeSites, validHost,
} from "resource://crust-home/commands.mjs";

const html = "http://www.w3.org/1999/xhtml";
const nameKey = "crust-workspace";
const shortcutKey = "crust.commands.keys";
const sleepKey = "crust.sleep.minutes";
const leanKey = "crust.memory.lean";
const awakeKey = "crust.sleep.keepAwake";
const controllers = new Map();
const requestedNames = new WeakMap();
const prefs = Services.prefs;
let savedHosts, exceptions;
function keepAwake() {
  const raw = prefs.getStringPref(awakeKey, "[]");
  if (raw !== savedHosts) {
    exceptions = awakeSites(raw);
    savedHosts = raw;
  }
  return exceptions;
}
const sleepDelay = () => sleepMinutes(prefs.getIntPref(sleepKey, defaultSleepMinutes));
const keymap = () => bindings(prefs.getStringPref(shortcutKey, ""));
const windows = () => [...controllers.keys()].filter(w => !w.closed && w.gBrowser);
const count = n => n.toLocaleString();
const plural = (n, label) => count(n) + " " + label + (n === 1 ? "" : "s");


const cleanup = new IdleCleanup({
  now: () => ChromeUtils.now ? ChromeUtils.now() : Cu.now(),
  dispatch: callback => ChromeUtils.idleDispatch(callback),
  enabled: () => prefs.getBoolPref(leanKey, true),
  safe() {
    try {
      let found = false;
      for (const win of Services.wm.getEnumerator("navigator:browser")) {
        if (PrivateBrowsingUtils.isWindowPrivate(win) || !controllers.has(win) ||
            controllers.get(win).busy || busyWindow(win)) return false;
        found = true;
      }
      return found;
    } catch { return false; }
  },
  release(done) {
    // Use Firefox's own asynchronous minimizer. It decides what can be
    // reclaimed. No tab discard, extension restart or storage changes.
    Cc["@mozilla.org/memory-reporter-manager;1"]
      .getService(Ci.nsIMemoryReporterManager).minimizeMemoryUsage(done);
  },
});

function noteInput(event) {
  if (event.isTrusted) cleanup.activity();
}

const dailyKey = "crust.updates.daily";
const failedKey = "crust.updates.failed";
const checkedKey = "crust.updates.attempt";
const releaseKey = "crust.updates.latest";
const checkedAt = () => Number(prefs.getStringPref(checkedKey, "0"));
let pending;

function check(win, manual = false) {
  if (pending) return pending;
  if (!manual && !due(prefs.getBoolPref(dailyKey, false), checkedAt())) return;
  prefs.setStringPref(checkedKey, String(Date.now()));
  pending = checkReleases(win.fetch.bind(win), win.AbortSignal.timeout(12000))
    .then(latest => {
      prefs.setStringPref(releaseKey, latest);
      prefs.clearUserPref(failedKey);
    }).catch(() => { prefs.setBoolPref(failedKey, true); })
    .finally(() => {
      pending = null;
      for (const c of controllers.values()) {
        if (c.dialog?.open && c.view === "updates") c.open("updates");
      }
    });
  return pending;
}

function nameOf(win) {
  return workspaceName(win.SessionStore.getCustomWindowValue(win, nameKey)) || controllers.get(win)?.fallback || "Main";
}

function activate(win) {
  if (win.windowState === win.STATE_MINIMIZED) win.restore();
  win.focus();
}

export function attach(win) {
  if (PrivateBrowsingUtils.isWindowPrivate(win) || !win.toolbar.visible || controllers.has(win)) return;
  const controller = new Desktop(win);
  controllers.set(win, controller);
  cleanup.startup((run, ms) => win.setTimeout(run, ms));
  check(win);
  win.addEventListener("unload", () => {
    controllers.delete(win);
    win.clearInterval(controller.timer);
  }, { once: true });
  const name = requestedNames.get(win);
  if (name) win.SessionStore.setCustomWindowValue(win, nameKey, name);
}

export function openPanel(win, id) {
  if (!["commands", "spaces", "privacy", "memory", "keys", "updates"].includes(id)) return false;
  const controller = controllers.get(win);
  if (!controller) return false;
  controller.open(id);
  return true;
}

class Desktop {
  constructor(win) {
    this.win = win;
    this.doc = win.document;
    this.tabs = win.gBrowser;
    const taken = new Set(windows().map(nameOf));
    this.fallback = "Main";
    for (let i = 2; taken.has(this.fallback); i++) this.fallback = "Window " + i;
    this.lastUsed = new WeakMap();
    this.guards = new WeakMap();
    this.idleSince = Date.now();
    cleanup.activity();
    for (const type of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) {
      win.addEventListener(type, noteInput, { capture: true, passive: true });
    }
    const container = this.tabs.tabContainer;
    container.addEventListener("TabClose", event => {
      cleanup.activity();
      if (!event.target.hasAttribute("pending")) cleanup.retired();
    });
    container.addEventListener("TabOpen", event => this.lastUsed.set(event.target, Date.now()));
    container.addEventListener("TabAttrModified", event => {
      // After a call or a song, start a fresh grace period.
      const changed = event.detail?.changed;
      if (Array.isArray(changed) && changed.some(key => ["soundplaying", "sharing", "pictureinpicture"].includes(key))) {
        this.lastUsed.set(event.target, Date.now());
      }
    });
    container.addEventListener("TabSelect", event => {
      cleanup.activity();
      this.guards.delete(event.target);
      if (event.detail?.previousTab) this.lastUsed.set(event.detail.previousTab, Date.now());
    });
    win.addEventListener("keydown", e => {
      if (!e.isTrusted || e.defaultPrevented || this.doc.fullscreenElement) return;
      if (e.key === "Escape" && this.focused && !this.dialog?.open) {
        this.focus(false);
        return;
      }
      if (!e.shiftKey || !(e.altKey || e.ctrlKey)) return;
      const id = shortcut(e, keymap());
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      if (this.dialog?.open && this.view === id) this.close();
      else this.open(id);
    }, true);
    this.timer = win.setInterval(() => {
      check(win);
      const minutes = sleepDelay();
      if (minutes) this.sleep(minutes).catch(console.error);
      cleanup.check();
    }, 60000);
  }

  element(tag, text, cls) {
    const el = this.doc.createElementNS(html, tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  button(title, run, cls) {
    const button = this.element("button", title, cls);
    button.type = "button";
    button.addEventListener("click", async () => {
      try { await run(); }
      catch (error) {
        console.error("Crust command failed", error);
        this.message("The command could not be completed. Check the active window.");
      }
    });
    return button;
  }

  mount() {
    const dialog = this.dialog = this.element("dialog");
    dialog.id = "crust-commands";
    dialog.style.cssText = "position:fixed;inset:0;margin:auto;padding:0;border:0;border-radius:18px;" +
      "width:min(540px,94vw);max-height:92vh;overflow:auto;box-shadow:0 14px 70px #08081950";
    const sheet = this.element("style");
    sheet.textContent = "#crust-commands::backdrop {background:rgba(22,19,30,.32)}";
    const host = this.element("div");
    this.root = host.attachShadow({ mode: "open" });
    const style = this.element("style", desktop);
    this.header = this.element("header");
    this.main = this.element("main");
    this.footer = this.element("footer");
    this.root.append(style, this.header, this.main, this.footer);
    dialog.append(host);
    this.doc.documentElement.append(sheet, dialog);
    dialog.addEventListener("click", event => {
      if (event.target === dialog) this.close();
    });
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      this.main.replaceChildren();
      this.footer.replaceChildren();
      this.header.replaceChildren();
      this.view = null;
    });
  }

  close() {
    if (this.dialog?.open) this.dialog.close();
  }

  message(text) {
    const p = this.element("p", text);
    p.setAttribute("role", "alert");
    this.main.querySelector("[role=alert]")?.remove();
    this.main.append(p);
    p.scrollIntoView({ block: "nearest" });
  }

  open(id) {
    if (id === "focus") {
      this.close();
      this.focus(!this.focused);
      return;
    }
    if (id === "next") {
      this.close();
      const all = windows();
      if (all.length < 2) this.open("spaces");
      else activate(all[(all.indexOf(this.win) + 1) % all.length]);
      return;
    }
    if (!this.dialog) this.mount();
    this.view = id;
    this.main.removeAttribute("role");
    const name = actions[id] || (id === "updates" ? "Crust updates" : "Keyboard shortcuts");
    this.dialog.setAttribute("aria-label", name);
    this.header.replaceChildren();
    this.main.replaceChildren();
    this.footer.replaceChildren();
    if (id !== "commands") {
      const back = this.button("←", () => this.open("commands"));
      back.setAttribute("aria-label", "Back to commands");
      this.header.append(back);
    }
    this.heading = this.element("h2", name);
    const close = this.button("×", () => this.close());
    close.setAttribute("aria-label", "Close");
    this.header.append(this.heading, close);
    if (!this.dialog.open) this.dialog.showModal();
    if (id === "commands") this.commands();
    if (id === "spaces") this.spaces();
    if (id === "keys") this.keys();
    if (id === "memory") this.memory();
    if (id === "privacy") this.privacy();
    if (id === "updates") this.updates();
    this.main.scrollTop = 0;
    if (id !== "commands" && id !== "spaces") this.header.firstChild.focus();
  }

  row(title, detail, run, hint) {
    const button = this.button("", run, "row");
    const text = this.element("span");
    text.append(this.element("strong", title));
    if (detail) text.append(this.element("small", detail));
    button.append(text);
    if (hint) button.append(this.element("kbd", hint));
    this.main.append(button);
    return button;
  }

  commands() {
    const input = this.element("input");
    input.placeholder = "Search commands, tabs and workspaces";
    input.setAttribute("aria-label", input.placeholder);
    input.autocomplete = "off";
    input.spellcheck = false;
    this.heading.replaceWith(input);
    const keys = keymap();
    if (keys.commands) input.after(this.element("kbd", keys.commands));
    const rows = [
      { title: "Workspaces", id: "spaces", tags: "window switch create rename" },
      { title: this.focused ? "Exit focus mode" : "Enter focus mode", id: "focus", tags: "hide tabs" },
      { title: "Sleeping tabs", id: "memory", tags: "memory unload performance keep awake exceptions" },
      { title: "Process monitor", tags: "ram cpu memory performance", run: () => this.monitor() },
      { title: "Privacy dashboard", id: "privacy", tags: "protection trackers" },
      { title: "Keyboard shortcuts", id: "keys", tags: "hotkeys customize" },
      { title: "Crust updates", id: "updates", tags: "version about releases",
        detail: newer(prefs.getStringPref(releaseKey, ""), version) ? "New version available" : "" },
      { title: "Next workspace", id: "next", tags: "window switch" },
      { title: "New tab", run: () => this.win.BrowserCommands.openTab() },
      { title: "Manage bookmarks", run: () => this.win.PlacesCommandHook.showPlacesOrganizer("AllBookmarks") },
      { title: "Import browser data", run: () => this.win.openPreferences("general-migrate") },
      { title: "Manage extensions", run: () => this.win.openTrustedLinkIn("about:addons", "tab") },
      { title: "Firefox settings", run: () => this.win.openPreferences("paneGeneral") },
    ];
    for (const win of windows()) {
      if (win !== this.win) rows.push({ title: "Switch to " + nameOf(win), tags: "workspace", run: () => activate(win) });
    }
    for (const win of windows()) {
      const name = nameOf(win);
      for (const tab of win.gBrowser.tabs) {
        if (tab.closing || tab.hidden) continue;
        const uri = tab.linkedBrowser.currentURI;
        const site = uri?.schemeIs("http") || uri?.schemeIs("https") ? uri.displayHost : "";
        rows.push({
          title: tab.label || "Untitled", tags: "tab", detail: "Tab · " + name + (site ? " · " + site : ""),
          run: () => {
            if (win.closed || !tab.isConnected || tab.closing) return;
            activate(win);
            win.gBrowser.selectedTab = tab;
          },
        });
      }
    }
    let items, active;
    const select = index => {
      if (!items.length) return;
      active = (index + items.length) % items.length;
      items.forEach((item, n) => item.setAttribute("aria-selected", String(n === active)));
      input.setAttribute("aria-activedescendant", items[active].id);
      items[active].scrollIntoView({ block: "nearest" });
    };
    this.main.id = "results";
    this.main.setAttribute("role", "listbox");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-controls", "results");
    const filter = () => {
      this.main.replaceChildren();
      input.removeAttribute("aria-activedescendant");
      const found = matches(rows, input.value);
      let previousSection;
      items = found.slice(0, 100).map((item, i) => {
        const section = item.tags === "tab" ? "Open tabs" : item.tags === "workspace" ? "Workspaces" : "Commands";
        if (section !== previousSection) {
          this.main.append(this.element("h3", section));
          previousSection = section;
        }
        const button = this.row(item.title, item.detail, () => {
          if (item.id) this.open(item.id);
          else { this.close(); item.run(); }
        }, keys[item.id]);
        button.id = "choice-" + i;
        button.tabIndex = -1;
        button.setAttribute("role", "option");
        return button;
      });
      if (!items.length) this.main.append(this.element("p", "No matching tabs or commands."));
      this.footer.replaceChildren(this.element("span", "↑ ↓  Select   ·   Enter  Open   ·   Esc  Close"),
        this.element("span", found.length > 100 ? "First 100 matches" : nameOf(this.win)));
      select(0);
    };
    input.addEventListener("input", filter);
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Enter") items[active]?.click();
      else if (event.key === "ArrowDown") select(active + 1);
      else if (event.key === "ArrowUp") select(active - 1);
      else return;
      event.preventDefault();
    });
    filter();
    input.focus();
  }

  spaces() {
    const input = this.element("input");
    input.placeholder = "Workspace name";
    input.maxLength = 48;
    input.setAttribute("aria-label", input.placeholder);
    const save = create => {
      const name = workspaceName(input.value);
      if (!name) return this.message("Enter a workspace name.");
      if (windows().some(w => (create || w !== this.win) && nameOf(w).toLowerCase() === name.toLowerCase())) {
        return this.message("That name is already in use.");
      }
      if (create) {
        this.close();
        const win = this.win.OpenBrowserWindow({ private: false });
        requestedNames.set(win, name);
      } else {
        this.win.SessionStore.setCustomWindowValue(this.win, nameKey, name);
        this.open("spaces");
      }
    };
    const line = this.element("div", undefined, "line");
    const create = this.button("Create", () => save(true), "primary");
    input.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); create.click(); }
    });
    line.append(input, this.button("Rename current", () => save(false)), create);
    this.main.append(line, this.element("h3", "Open windows"));
    const active = this.tabs.selectedTab;
    const canMove = () => active?.isConnected && active.selected && !active.closing &&
      !active.pinned && !active.splitview && !active.group && !active.multiselected &&
      this.tabs.visibleTabs.length > 1 &&
      ["http", "https"].includes(active.linkedBrowser.currentURI.scheme);
    for (const win of windows()) {
      const tabs = win.gBrowser;
      const here = win === this.win;
      const button = this.row(nameOf(win), plural(tabs.tabs.length, "tab") + " · " + tabs.selectedTab.label,
        () => { this.close(); activate(win); }, here ? "Current" : "Switch");
      if (here) {
        button.setAttribute("aria-current", "true");
      } else if (canMove()) {
        const move = this.button("Move tab", () => {
          if (!canMove() || win.closed) return this.open("spaces");
          const moved = tabs.adoptTab(active, { tabIndex: tabs.tabs.length, selectTab: true });
          if (!moved) return this.message("This tab cannot be moved right now.");
          this.close();
          activate(win);
        });
        move.setAttribute("aria-label", "Move current tab to " + nameOf(win));
        const group = this.element("div", undefined, "move");
        button.replaceWith(group);
        group.append(button, move);
      }
    }
    this.main.append(this.element("p", "Each workspace is a separate window. Logins and bookmarks are shared. Turn on session restore to reopen these windows together."));
    this.footer.append(this.element("span", "Current workspace · " + nameOf(this.win)),
      this.button("Startup settings", () => { this.close(); this.win.openPreferences("paneHome"); }));
    input.focus();
  }

  keys() {
    const map = keymap();
    this.main.append(this.element("p", "Choose a shortcut or turn it off. Changes apply across this profile. You can always open Commands from a new tab."));
    for (const [id, title] of Object.entries(actions)) {
      const select = this.select(title, choices.map(key => [key, key || "Off"]), map[id]);
      select.addEventListener("change", () => {
        const updated = keymap();
        if (select.value && Object.keys(updated).some(k => k !== id && updated[k] === select.value)) {
          select.value = updated[id];
          return this.message("Already assigned. Turn off the other shortcut first.");
        }
        updated[id] = select.value;
        prefs.setStringPref(shortcutKey, JSON.stringify(updated));
        this.main.querySelector("[role=alert]")?.remove();
      });
    }
    this.footer.append(this.element("span", "Shortcuts use physical key positions."),
      this.button("Reset shortcuts", () => { prefs.clearUserPref(shortcutKey); this.open("keys"); }));
  }

  select(title, options, current) {
    const label = this.element("label");
    const input = this.element("select");
    for (const [value, text] of options) {
      const option = this.element("option", text);
      option.value = String(value);
      input.append(option);
    }
    input.value = String(current);
    label.append(this.element("span", title), input);
    this.main.append(label);
    return input;
  }

  focus(enabled) {
    this.focused = enabled;
    if (!enabled) {
      this.focusStyle?.remove();
      this.exit?.remove();
      return;
    }
    // Leave the address bar, site identity, permission prompts and window
    // controls intact. Removing the stylesheet restores the user's layout.
    this.focusStyle = this.element("style", `
      :root:not([customizing]) :is(#tabbrowser-tabs, #tabs-newtab-button, #new-tab-button,
        #alltabs-button, #PersonalToolbar) {
        visibility: collapse !important;
      }
      :root:not([customizing]) :is(#sidebar-container, #sidebar-launcher-splitter,
        #sidebar-box, #sidebar-splitter) {
        display: none !important;
      }
      #crust-exit-focus { color: var(--toolbar-color); background: var(--toolbar-field-background-color);
        border: 1px solid currentColor; border-radius: 8px; padding: 4px 10px; margin: 3px 6px;
        font: 500 12px system-ui; align-self: center; cursor: pointer; }
    `);
    this.exit = this.button("Exit focus", () => this.focus(false));
    this.exit.id = "crust-exit-focus";
    this.exit.title = "Exit focus mode (Esc)";
    this.doc.documentElement.append(this.focusStyle);
    this.doc.getElementById("nav-bar").append(this.exit);
  }

  guardFor(tab) {
    const guard = this.guards.get(tab);
    if (guard && guard.id === tab.linkedBrowser?.browsingContext?.currentWindowGlobal?.innerWindowId) {
      return guard.reason;
    }
    return "";
  }

  reason(tab, minutes) {
    const browser = tab.linkedBrowser;
    if (!browser || tab.closing || !tab.isConnected) return "Closed";
    if (tab.hasAttribute("pending") || !browser.isConnected) return "Sleeping";
    const lastUsed = Math.max(tab.lastAccessed, this.lastUsed.get(tab) || 0, this.idleSince);
    if (minutes && Date.now() - lastUsed < minutes * 60000) return "Recently used";
    // Do not serialize a protected tab's session again every minute.
    // Selecting it clears the guard. Navigation replaces its window global.
    if (minutes && this.guardFor(tab)) return "Protected";
    const context = browser.browsingContext;
    const page = context?.currentWindowGlobal;
    const uri = browser.currentURI;
    try {
      const sites = keepAwake();
      return sleepReason({
        selected: tab.selected || tab.multiselected, split: !!tab.splitview,
        pinned: tab.pinned, web: uri?.schemeIs("https") || uri?.schemeIs("http"),
        exempt: sites.size > 0 && sites.has(webHost(uri?.spec)),
        ready: page && browser.isRemoteBrowser && !tab.hasAttribute("busy"),
        protected: tab.undiscardable || tab.hidden || browser.hasBeforeUnload ||
          tab.hasAttribute("attention") || browser.hasAttribute("tabmodalPromptShowing") ||
          browser.tabDialogBox?._tabDialogManager._dialogs.length,
        media: tab.soundPlaying || tab.pictureinpicture || tab.activeMediaBlocked ||
          context?.mediaController?.isPlaying || tab.hasAttribute("soundplaying"),
        sharing: tab.hasAttribute("sharing") || this.win.webrtcUI.browserHasStreams(browser) ||
          page?.hasActivePeerConnections(),
        lastUsed,
      }, minutes);
    } catch { return "Protected"; }
  }

  async sleep(minutes) {
    if (this.busy) return 0;
    this.busy = true;
    let total = 0;
    try {
      for (const tab of [...this.tabs.tabs]) {
        if (this.win.closed || (minutes && sleepDelay() !== minutes)) break;
        if (this.reason(tab, minutes)) continue;
        const page = tab.linkedBrowser.browsingContext.currentWindowGlobal;
        try {
          // ESR 115 lacks prepareDiscardBrowser. Use the same session flush
          // directly on both engines and keep the tab on failure.
          const { TabStateFlusher } = ChromeUtils.importESModule(
            "resource:///modules/sessionstore/TabStateFlusher.sys.mjs"
          );
          if (await TabStateFlusher.flush(tab.linkedBrowser) === false) continue;
          // The user might have switched tabs or navigated during the flush.
          if (this.win.closed || (minutes && sleepDelay() !== minutes)) break;
          if (this.reason(tab, minutes) || tab.linkedBrowser.browsingContext.currentWindowGlobal !== page) continue;
          const state = JSON.parse(this.win.SessionStore.getTabState(tab));
          const guard = sessionGuard(state, minutes > 0);
          if (guard) {
            this.guards.set(tab, { reason: guard, id: page.innerWindowId });
            continue;
          }
          this.guards.delete(tab);
          // Never force an unload. Firefox checks for pending dialogs and
          // beforeunload handlers again at the point of discard.
          if (this.tabs.discardBrowser(tab)) total++;
        } catch { /* Leave a tab alone if Firefox cannot save its state. */ }
      }
    } finally { this.busy = false; }
    if (total) cleanup.retired(total);
    return total;
  }

  monitor() {
    this.close();
    this.win.switchToTabHavingURI("about:processes", true);
  }

  changeException(host, add) {
    const sites = new Set(keepAwake());
    if (add) {
      if (!validHost(host)) return;
      sites.add(host);
    } else {
      sites.delete(host);
    }
    if (sites.size) prefs.setStringPref(awakeKey, JSON.stringify([...sites].sort()));
    else prefs.clearUserPref(awakeKey);
    this.open("memory");
  }

  siteControls() {
    const current = webHost(this.tabs.selectedBrowser.currentURI?.spec);
    const sites = keepAwake();
    this.main.append(this.element("h3", "Keep awake"));
    const siteRow = host => {
      const saved = sites.has(host);
      const line = this.element("div", undefined, "row site-rule");
      const toggle = this.button(saved ? "Remove" : "Keep awake", () => this.changeException(host, !saved));
      toggle.setAttribute("aria-label", saved ? "Remove " + host + " from Keep awake" : "Keep " + host + " awake");
      const copy = this.element("span");
      const name = this.element("strong", host);
      name.title = host;
      copy.append(name, this.element("small", saved ? "Always awake" : "Apply to all tabs on this host"));
      line.append(copy, toggle);
      return line;
    };
    if (current && validHost(current)) this.main.append(siteRow(current));
    else this.main.append(this.element("p", "Open this panel on a website to keep it awake."));
    const others = [...sites].filter(host => host !== current);
    if (others.length) {
      const details = this.element("details");
      details.className = "awake";
      details.append(this.element("summary", "Other saved sites (" + count(others.length) + ")"));
      for (const host of others) details.append(siteRow(host));
      this.main.append(details);
    }
  }

  memory() {
    const tabs = Array.from(this.tabs.tabs);
    const reasons = tabs.map(tab => this.reason(tab, 0));
    const sleeping = reasons.filter(reason => reason === "Sleeping").length;
    const candidates = reasons.filter(reason => !reason).length;
    const lead = this.element("div");
    lead.append(this.element("strong", count(sleeping) + " of " + plural(tabs.length, "tab") + " asleep"),
      this.element("small", nameOf(this.win) + " · " + plural(candidates, "background tab") + " to check"));
    const summary = this.element("div", undefined, "memory-summary lead");
    const actions = this.element("div", undefined, "memory-actions");
    const status = this.element("small", "Free unused memory across windows without sleeping tabs.", "cleanup-status");
    status.setAttribute("role", "status");
    status.id = "crust-cleanup-status";
    const free = this.button("Free memory now", async () => {
      free.disabled = true;
      status.textContent = "Freeing memory…";
      const ok = await cleanup.run();
      if (!free.isConnected) return;
      status.textContent = ok ? "Memory cleanup finished." : "Memory cleanup is unavailable.";
      free.disabled = false;
    });
    free.setAttribute("aria-describedby", status.id);
    actions.append(free, this.button("Process monitor", () => this.monitor()));
    summary.append(lead, actions, status);
    this.main.append(summary);
    const lean = this.select("Process startup", [
      ["lean", "Save memory"], ["normal", "Firefox defaults"],
    ], prefs.getBoolPref(leanKey, true) ? "lean" : "normal");
    lean.addEventListener("change", () => prefs.setBoolPref(leanKey, lean.value === "lean"));
    this.main.append(this.element("p", "Save memory starts fewer processes and reclaims unused memory when idle. Restart Crust after changing this setting."));
    const interval = this.select("Sleep inactive tabs after", intervals.map(n =>
      [n, n ? n + " minutes" : "Off"]), sleepDelay());
    interval.addEventListener("change", () => {
      const value = Number(interval.value);
      if (!intervals.includes(value)) return;
      prefs.setIntPref(sleepKey, value);
      for (const c of controllers.values()) c.idleSince = Date.now();
    });
    this.main.append(this.element("p", "Tabs reload when opened. Pin unsaved work to keep it awake."));
    this.siteControls();
    const now = this.button("Sleep background tabs", async () => {
      now.disabled = true;
      const n = await this.sleep(0);
      if (this.dialog.open && this.view === "memory") {
        this.open("memory");
        this.footer.firstChild.textContent = plural(n, "tab") + " put to sleep";
      }
    }, "primary");
    now.disabled = !candidates || !!this.busy;
    this.footer.append(this.element("span", "This workspace only"), now);
    this.main.append(this.element("h3", "Tabs in this workspace"));
    for (const [i, tab] of tabs.entries()) {
      const label = reasons[i] || this.guardFor(tab) || "Check before sleeping";
      this.row(tab.label || "Untitled", label, () => {
        if (tab.isConnected && !tab.closing) { this.close(); this.tabs.selectedTab = tab; }
      });
    }
  }


  updates() {
    const latest = prefs.getStringPref(releaseKey, "");
    const current = newer(latest, version);
    const lead = this.element("div", undefined, "lead crust-version");
    lead.append(this.element("strong", "Crust " + version));
    let status = "No recent check";
    if (latest) status = current ? "Version " + latest + " is available" : "No newer version found";
    if (prefs.getBoolPref(failedKey, false)) status = "Couldn’t reach GitHub. Try again later.";
    if (pending) status = "Checking GitHub…";
    lead.append(this.element("small", status));
    this.main.append(lead);
    const auto = this.select("Check GitHub for updates", [["off", "Manually"], ["on", "Daily"]],
      prefs.getBoolPref(dailyKey, false) ? "on" : "off");
    auto.addEventListener("change", () => {
      prefs.setBoolPref(dailyKey, auto.value === "on");
      if (check(this.win)) this.open("updates");
    });
    this.main.append(this.element("p", "Checks include prereleases. Daily checks run while a regular window is open. A badge on Home shows when a newer version is available. Download and install updates yourself."));
    if (checkedAt()) this.main.append(this.element("p", "Last attempt · " + new Date(checkedAt()).toLocaleString()));
    const button = this.button("Check now", () => {
      check(this.win, true);
      this.open("updates");
    });
    button.disabled = !!pending;
    this.footer.append(button, this.button("Open releases ↗", () => {
      this.close();
      this.win.openWebLinkIn("https://github.com/y4ylop/Crust/releases", "tab");
    }, "primary"));
  }

  async privacy() {
    const status = this.element("div", undefined, "lead");
    status.append(this.element("strong", "Reading Firefox protections…"));
    this.main.append(status);
    const https = prefs.getBoolPref("dom.security.https_only_mode", false);
    const mode = prefs.getStringPref("browser.contentblocking.category", "custom");
    this.main.append(this.element("p", "Tracking protection · " + mode + "   /   HTTPS-Only Mode · " + (https ? "On" : "Off for regular windows")));
    const chart = this.element("div");
    this.main.append(chart, this.element("p", "Local Firefox protection events across this profile. Extension blocks, including uBlock Origin, are counted separately by those extensions."));
    this.footer.append(
      this.button("Privacy settings", () => { this.close(); this.win.openPreferences("panePrivacy"); }),
      this.button("Firefox protections", () => { this.close(); this.win.openTrustedLinkIn("about:protections", "tab"); }));
    try {
      const types = Ci.nsITrackingDBService;
      const db = Cc["@mozilla.org/tracking-db-service;1"].getService(types);
      const labels = new Map([
        [types.TRACKERS_ID, "Tracking content"], [types.TRACKING_COOKIES_ID, "Tracking cookies"],
        [types.CRYPTOMINERS_ID, "Cryptominers"], [types.FINGERPRINTERS_ID, "Fingerprinters"],
        [types.SUSPICIOUS_FINGERPRINTERS_ID, "Fingerprinters"], [types.SOCIAL_ID, "Social trackers"],
      ]);
      const now = Date.now();
      const records = await db.getEventsByDateRange(now - 6 * 86400000, now);
      const events = [];
      for (const record of records) {
        events.push([labels.get(record.getResultByName("type")), record.getResultByName("count")]);
      }
      const { rows, total } = breakdown(events);
      status.replaceChildren(this.element("strong", plural(total, "protection event")),
        this.element("small", "Last 7 days · UTC"));
      if (!total) chart.append(this.element("p", "No events recorded in this period."));
      for (const [name, number] of rows) {
        const line = this.element("div", undefined, "row");
        const span = this.element("span", name);
        const meter = this.element("div", undefined, "meter");
        const fill = this.element("i");
        fill.style.width = (number * 100 / total) + "%";
        meter.append(fill);
        span.append(meter);
        line.append(span, this.element("b", count(number), "badge"));
        chart.append(line);
      }
    } catch {
      status.replaceChildren(this.element("strong", "Protection totals unavailable"));
    }
  }
}
