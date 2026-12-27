import { html, css, logo, surface } from "resource://crust-home/Assets.sys.mjs";
import {
  initial, sites, backup, restore, webURL, remove, drop, findSite, shift, swatch, isLight, accent, cssAllowed,
} from "resource://crust-home/model.mjs";

const palette = ["#18181d", "#203244", "#213b35", "#cec5e0", "#f5e8da", "#fbfaf7"];
const art = `
  <div class="wallpaper" aria-hidden="true">
    <div class="sun"></div><div class="hill far"></div><div class="hill ridge"></div>
    <div class="hill near"></div><div class="hill edge"></div>
  </div>
  <main class="home">
    <div class="content">
      <time class="clock" hidden></time>
      <div class="brand">${logo}Crust</div>
      <div class="pins" role="group" aria-label="Pinned sites"></div>
    </div>
  </main>`;

function tone(site) {
  let hash = 0;
  for (const c of new URL(site.url).hostname) hash = (hash * 31 + c.charCodeAt(0)) % 360;
  return "hsl(" + hash + " 42% 33%)";
}

function label(site) {
  return Array.from(site.title)[0].toUpperCase();
}

// Both ESRs check for an empty body before starting their default new-tab
// renderer at DOMContentLoaded. Only retire a known, unused placeholder.
function prepareHome(doc) {
  if (doc.readyState !== "interactive" || !doc.body?.classList.contains("activity-stream") ||
      Services.prefs.getBoolPref("browser.newtabpage.activity-stream.selfLoading.enabled", false) ||
      Services.prefs.getBoolPref("browser.newtabpage.activity-stream.remote-renderer.enabled", false) ||
      !doc.body.querySelector(":scope > div#root:empty")) return;
  for (const child of doc.body.children) {
    if (!child.matches("div#root:empty, div#footer-asrouter-container:empty, script[src]")) return;
  }
  doc.body.replaceChildren();
}

export class CrustHomeChild extends JSWindowActorChild {
  async handleEvent(event) {
    const doc = this.document;
    if (!["about:home", "about:newtab"].includes(doc.documentURI) ||
        doc.nodePrincipal.originAttributes.privateBrowsingId || this.root) return;
    if (event.type === "DOMDocElementInserted") {
      doc.addEventListener("readystatechange", () => prepareHome(doc), { once: true });
      return;
    }
    try {
      const snapshot = await this.sendQuery("Load");
      if (!this.document?.body) return;
      this.groups = snapshot.groups;
      this.splitView = snapshot.splitView;
      this.mount(doc);
      this.update(snapshot);
      doc.body.append(this.host);
    } catch (error) {
      console.error("Crust Home could not load", error);
    }
  }

  mount(doc) {
    const win = this.contentWindow;
    this.host = doc.createElement("div");
    this.host.id = "crust-home";
    this.root = this.host.attachShadow({ mode: "open" });
    // Only fixed strings compiled into the launcher are parsed as markup.
    this.root.innerHTML = html;
    this.$ = selector => this.root.querySelector(selector);
    this.view = this.$("#surface").attachShadow({ mode: "open" });
    this.view.innerHTML = art;
    this.at = selector => this.view.querySelector(selector);
    const sheet = text => {
      const value = new win.CSSStyleSheet();
      value.replaceSync(text);
      return value;
    };
    this.custom = sheet("");
    if (Services.appinfo.platformVersion.startsWith("115.")) {
      // ESR 115 cannot assign adoptedStyleSheets from a window actor. Its
      // start-page policy allows packaged stylesheets but blocks inline CSS.
      for (const [root, name] of [[this.root, "home"], [this.view, "surface"]]) {
        const link = doc.createElement("link");
        link.rel = "stylesheet";
        link.href = "resource://crust-styles/" + name + ".css";
        root.append(link);
      }
      this.$("#css").closest("details").hidden = true;
    } else {
      this.root.adoptedStyleSheets = [sheet(css)];
      this.view.adoptedStyleSheets = [sheet(surface), this.custom];
    }
    doc.addEventListener("visibilitychange", () => this.tick());
    this.media = win.matchMedia("(prefers-color-scheme: dark)");
    this.media.addEventListener("change", () => {
      this.slot = null;
      this.appearance();
    });

    this.on("#customize", async () => {
      this.show("settings");
      this.$("#bar").value = await this.sendQuery("ToolbarMode");
    });
    this.on("#bookmarks", () => this.library());
    for (const button of this.root.querySelectorAll(".close")) {
      this.on(button, () => this.show(null));
    }
    this.on("#page", e => {
      if (e.target === this.$("#surface") && !e.composedPath().some(n => n.localName === "button" || n.localName === "a")) {
        this.show(null);
      }
    });
    doc.addEventListener("keydown", e => {
      if (e.key === "Escape" && this.panel) {
        e.preventDefault();
        this.show(null);
      }
    });
    this.bindBrowser();
    this.bindAppearance();
    this.bindEditor();
    this.on("#bookmark", () => this.edit(null, true));
    this.on("#manage", () => this.sendQuery("Library"));
    this.on("#search", () => this.search(), "input");
    this.on("#folderForm", async e => {
      e.preventDefault();
      const title = this.$("#folderName").value.trim();
      if (!title) return this.notify("Enter a folder name.");
      await this.save({ tiles: this.state.tiles.map(t => t.id === this.folderId ? { ...t, title } : t) });
      this.show(null);
    }, "submit");
    this.on("#ungroup", async () => {
      await this.save({ tiles: this.state.tiles.flatMap(t => t.id === this.folderId ? t.items : [t]) });
      this.show(null);
    });
    for (const id of ["openGroup", "openPair"]) {
      this.on("#" + id, async () => {
        const result = await this.sendQuery("OpenFolder", {
          id: this.folderId, split: id === "openPair", revision: this.revision,
        });
        if (result) this.notify(result);
        else this.show(null);
      });
    }
    this.on("#addInside", () => this.edit(null, false, this.folderId));
  }

  on(target, action, type = "click") {
    const element = typeof target === "string" ? this.$(target) : target;
    element.addEventListener(type, async event => {
      try { await action(event); }
      catch (error) {
        console.error("Crust Home", error);
        this.notify("Couldn’t save the change. Try again.");
        this.appearance();
      }
    });
  }

  node(tag, className, text) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  button(title, callback) {
    const button = this.node("button", "", title);
    button.type = "button";
    this.on(button, callback);
    return button;
  }

  notify(message) {
    const out = this.$("output");
    out.textContent = message;
    out.hidden = false;
    this.contentWindow.clearTimeout(this.timeout);
    this.timeout = this.contentWindow.setTimeout(() => { out.hidden = true; }, 3500);
  }

  receiveMessage({ name, data }) {
    if (name === "UpdateBadge" && this.root) this.$("#updateBadge").hidden = !data;
    if (name === "Dismiss" && this.root) this.$("#welcome").hidden = true;
    if (name !== "Changed" || !this.root || data.revision <= this.revision) return;
    if (data.revision !== this.revision + 1) {
      this.sendQuery("Load").then(snapshot => this.update(snapshot));
      return;
    }
    this.update({ state: { ...this.state, ...data.patch }, revision: data.revision });
  }

  update({ state, revision, bar, welcome, updateAvailable }) {
    if (revision < this.revision) return;
    const first = !this.state;
    const changed = first || this.state.tiles !== state.tiles;
    this.revision = revision;
    this.state = state;
    if (updateAvailable !== undefined) this.$("#updateBadge").hidden = !updateAvailable;
    if (first) this.$("#welcome").hidden = !welcome;
    if (bar) this.$("#bar").value = bar;
    if (first || this.$("#css").value === this.lastCSS) {
      this.$("#css").value = state.css;
    }
    this.lastCSS = state.css;
    this.appearance();
    if (!changed) return;
    this.renderTiles();
    if (this.panel === "library") this.renderResults();
    if (this.panel === "folder") this.renderFolder();
  }

  async save(patch, backup = false) {
    const reply = await this.sendQuery("Save", { patch, backup, revision: this.revision });
    if (reply.stale) {
      this.update(reply);
      throw new Error("Another tab changed the page.");
    }
    if (reply.revision > this.revision) {
      this.update({ state: { ...this.state, ...patch }, revision: reply.revision });
    }
  }

  show(panel) {
    if (panel !== "confirm") this.pending = null;
    const previous = this.panel;
    if (!previous && panel) this.returnTo = this.view.activeElement || this.root.activeElement;
    this.panel = panel;
    this.$("#page").classList.toggle("panel-open", !!panel);
    for (const item of this.root.querySelectorAll("section")) item.hidden = item.id !== panel;
    this.$("#bookmarks").setAttribute("aria-expanded", String(panel === "library"));
    this.$("#customize").setAttribute("aria-expanded", String(panel === "settings"));
    if (previous === "settings" || panel === "settings") {
      this.slot = null;
      this.appearance();
    }
    if (panel) {
      this.$("#" + panel).scrollTop = 0;
      this.$("#" + panel + " .close").focus();
    } else if (previous) {
      (this.returnTo?.isConnected ? this.returnTo : this.$("#customize")).focus();
    }
  }

  bindBrowser() {
    for (const button of this.root.querySelectorAll("[data-panel]")) {
      this.on(button, async () => {
        if (!await this.sendQuery("Panel", button.dataset.panel)) this.notify("Open a regular Crust window to use Commands.");
      });
    }
    const dismiss = () => {
      this.$("#welcome").hidden = true;
      return this.sendQuery("Dismiss");
    };
    this.on("#dismiss", dismiss);
    this.on("#skip", dismiss);
    for (const button of this.root.querySelectorAll("[data-browser]")) {
      this.on(button, async () => {
        if (!this.$("#welcome").hidden) await dismiss();
        await this.browser();
      });
    }
    this.on("#back", () => this.$("#customize").click());
    for (const button of this.root.querySelectorAll("[data-action]")) {
      this.on(button, () => this.sendQuery("Open", button.dataset.action));
    }
    for (const id of ["session", "vertical", "https"]) {
      this.on("#" + id, async event => {
        const input = event.target;
        input.disabled = true;
        try { await this.sendQuery("Toggle", { id, value: input.checked }); }
        catch (error) { input.checked = !input.checked; throw error; }
        finally { input.disabled = false; }
      }, "change");
    }
    this.on("#backup", () => this.download("home"));
    this.on("#theme", () => this.download("theme"));
    this.on("#importFile", () => this.$("#restore").click());
    this.on("#restore", async e => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      if (file.size > 16 * 1024 ** 2) return this.notify("Choose a Crust JSON file under 16 MB.");
      try {
        const data = JSON.parse(await file.text());
        const state = restore(data, this.state);
        const theme = data.kind === "theme";
        this.confirm(state, theme ? "Import theme?" : "Restore Home?",
          theme ? "Replace your wallpapers, appearance and CSS. Your pins stay in place."
            : "Replace your Home layout and appearance with this backup, including " +
              sites(state.tiles).length + " pinned links.");
      } catch { this.notify("That file isn’t a valid Crust Home backup or theme."); }
    }, "change");
    this.on("#resetHome", () => this.confirm(initial(), "Reset Home?",
      "Remove pinned links and folders, wallpapers and custom styles from this profile."));
    this.on("#undo", async () => {
      const state = await this.sendQuery("Previous");
      this.confirm(state, "Restore previous Home?",
        "Revert to the layout saved before your last import, restore or reset.");
    });
    this.on("#cancel", () => this.browser());
    this.on("#replace", async () => {
      if (!this.pending || this.pending.revision !== this.revision) {
        await this.browser();
        return this.notify("Home changed in another tab. Review your changes and try again.");
      }
      this.$("#replace").disabled = true;
      try {
        await this.save(this.pending.state, true);
        this.$("#css").value = this.state.css;
        await this.browser();
        this.notify("Home updated");
      } finally { this.$("#replace").disabled = false; }
    });
  }

  async browser() {
    const settings = await this.sendQuery("Browser");
    this.$("#vertical").closest("label").hidden = !settings.canUseVertical;
    for (const id of ["session", "vertical", "https"]) this.$("#" + id).checked = settings[id];
    this.$("#undo").hidden = !settings.undo;
    this.show("browser");
  }

  download(kind) {
    const win = this.contentWindow;
    const text = JSON.stringify(backup(this.state, kind));
    const url = win.URL.createObjectURL(new win.Blob([text], { type: "application/json" }));
    const link = this.node("a");
    link.download = kind === "theme" ? "Crust-Theme.json" : "Crust-Home.json";
    link.href = url;
    this.root.append(link);
    link.click();
    link.remove();
    win.setTimeout(() => win.URL.revokeObjectURL(url), 30000);
  }

  confirm(state, title, summary) {
    this.pending = { state, revision: this.revision };
    this.$("#confirmTitle").textContent = title;
    this.$("#summary").textContent = summary;
    this.show("confirm");
  }

  bindAppearance() {
    for (const id of ["auto", "match", "glass", "clock", "clean", "format", "font"]) {
      this.on("#" + id, e => {
        if (id === "auto") this.slot = null;
        const field = e.target;
        return this.save({ [id]: field.type === "checkbox" ? field.checked : field.value });
      }, "change");
    }
    for (const button of this.root.querySelectorAll("[data-slot]")) {
      this.on(button, () => {
        this.slot = button.dataset.slot;
        this.appearance();
      });
    }
    for (const button of this.root.querySelectorAll("[data-type]")) {
      const type = button.dataset.type;
      this.on(button, () => type === "image" ? this.$("#upload").click() : this.save({ [this.active]: { type } }));
    }
    const solid = color => this.save({ [this.active]: { type: "solid", color } });
    for (const color of palette) {
      const button = this.button("", () => solid(color));
      button.style.backgroundColor = color;
      button.dataset.color = color;
      button.setAttribute("aria-label", "Solid " + color);
      this.$("#colors").insertBefore(button, this.$("#picker"));
    }
    this.on("#picker", e => solid(e.target.value), "change");
    this.on("#upload", e => this.photo(e.target), "change");
    this.on("#bar", e => this.sendQuery("Toolbar", e.target.value), "change");
    this.on("#reset", async () => {
      await this.save({ css: "" });
      this.$("#css").value = "";
    });
    this.on("#apply", async () => {
      const text = this.$("#css").value;
      if (!cssAllowed(text)) return this.notify("Use local rules only. Remove imports, URLs, variables, escapes and comments.");
      await this.save({ css: text });
      this.notify("Home styles saved");
    });
  }

  async photo(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const slot = this.active;
    if (!["image/png", "image/webp", "image/jpeg"].includes(file.type) || file.size > 25 * 1024 ** 2) {
      return this.notify("Choose a PNG, JPEG or WebP up to 25 MB.");
    }
    let bitmap;
    try {
      bitmap = await this.contentWindow.createImageBitmap(file);
    } catch { return this.notify("Couldn’t read that image."); }
    const canvas = this.node("canvas");
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let data = canvas.toDataURL("image/jpeg", .88);
    if (data.length >= 4200000) data = canvas.toDataURL("image/jpeg", .64);
    canvas.width = canvas.height = 24;
    ctx.drawImage(bitmap, 0, 0, 24, 24);
    bitmap.close();
    if (data.length >= 4200000) return this.notify("Try a smaller image.");
    const pixels = ctx.getImageData(0, 0, 24, 24).data;
    const channels = [0, 0, 0];
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      const weight = 18 + Math.max(r, g, b) - Math.min(r, g, b);
      total += weight;
      channels[0] += r * weight;
      channels[1] += g * weight;
      channels[2] += b * weight;
    }
    const color = "#" + channels.map(v => Math.round(v / total).toString(16).padStart(2, "0")).join("");
    await this.save({ [slot]: { type: "image", data, color } });
  }

  appearance() {
    const state = this.state;
    const dark = this.media.matches;
    this.active = state.auto ? this.slot || (dark ? "night" : "day") : "day";
    const bg = state[this.active];
    const page = this.$("#page");
    const wall = this.at(".wallpaper");
    const photo = bg.type === "image";
    page.classList.toggle("clean", state.clean);
    page.style.setProperty("--bg", swatch(bg));
    const light = bg.type === "dunes" || bg.type === "tide" || (bg.type === "solid" && isLight(bg.color));
    page.style.setProperty("--ink", light ? "#33272a" : "#fffaf6");
    if (state.match) page.style.setProperty("--accent", accent(bg, dark));
    else page.style.removeProperty("--accent");
    wall.className = "wallpaper " + bg.type;
    wall.classList.toggle("shaded", !state.clean);
    if (this.background !== bg) {
      wall.style.backgroundImage = photo ? 'url("' + bg.data + '")' : "";
      this.background = bg;
    }
    this.at(".home").classList.toggle("photo", photo);
    this.at(".home").hidden = state.clean;
    this.at(".pins").classList.toggle("glass", state.glass);
    if (this.appliedCSS !== state.css) {
      this.custom.replaceSync(state.css);
      this.appliedCSS = state.css;
    }
    for (const id of ["auto", "match", "glass", "clock", "clean"]) this.$("#" + id).checked = state[id];
    this.$("#slots").hidden = !state.auto;
    this.$("#typography").hidden = !state.clock;
    for (const id of ["font", "format"]) this.$("#" + id).value = state[id];
    for (const button of this.root.querySelectorAll("[data-type], [data-color], [data-slot]")) {
      const { type, color, slot } = button.dataset;
      const selected = type === bg.type || (color && bg.type === "solid" && color === bg.color) || slot === this.active;
      button.setAttribute("aria-pressed", String(!!selected));
    }
    this.$("#picker").value = bg.color || "#cf5b38";
    const sample = this.$('[data-type="image"] span');
    sample.style.backgroundImage = this.panel === "settings" ? wall.style.backgroundImage : "";
    sample.textContent = photo ? "" : "+";
    this.tick();
  }

  tick() {
    const win = this.contentWindow;
    win.clearTimeout(this.timer);
    const clock = this.at(".clock");
    clock.hidden = !this.state.clock;
    if (clock.hidden || this.state.clean || this.document.hidden) return;
    clock.className = "clock " + this.state.font;
    const options = { hour: "2-digit", minute: "2-digit" };
    if (this.state.format !== "local") options.hour12 = this.state.format === "12";
    clock.textContent = new Date().toLocaleTimeString(undefined, options);
    this.timer = win.setTimeout(() => this.tick(), 60050 - Date.now() % 60000);
  }

  renderTiles() {
    const pins = this.at(".pins");
    pins.replaceChildren();
    const icons = new Map();
    for (const item of this.state.tiles) {
      const box = this.node("div", "pin");
      box.dataset.id = item.id;
      const link = this.node(item.items ? "button" : "a", "shortcut");
      const icon = this.node("span", "tile");
      if (item.items) {
        icon.classList.add("group");
        for (const site of item.items.slice(0, 4)) {
          const mini = this.node("b", "", label(site));
          mini.style.setProperty("--tone", tone(site));
          icon.append(mini);
        }
        this.on(link, () => this.folder(item.id));
      } else {
        link.href = item.url;
        link.title = item.url;
        icon.style.setProperty("--tone", tone(item));
        const img = this.node("img");
        img.alt = "";
        img.hidden = true;
        this.on(img, () => { img.hidden = false; icon.classList.add("has-icon"); }, "load");
        // Firefox resolves page-icon locally from Places.
        icons.set(item.url, img);
        icon.append(this.node("b", "", label(item)), img);
      }
      icon.setAttribute("aria-hidden", "true");
      link.append(icon, this.node("span", "label", item.title));
      link.draggable = false;
      const edit = () => item.items ? this.folder(item.id) : this.edit(item);
      const more = this.button("•••", edit);
      more.className = "edit";
      more.setAttribute("aria-label", "Edit " + item.title);
      this.on(link, e => { e.preventDefault(); edit(); }, "contextmenu");
      this.drag(box, link, item);
      box.append(link, more);
      pins.append(box);
    }
    const add = this.button("", () => this.edit());
    add.className = "shortcut add";
    add.append(this.node("span", "tile", "+"), this.node("span", "label", "Add site"));
    const box = this.node("div", "pin");
    box.append(add);
    pins.append(box);
    if (icons.size) {
      this.sendQuery("Icons").then(urls => {
        for (const url of urls) {
          const img = icons.get(url);
          if (img?.isConnected) img.src = "page-icon:" + url;
        }
      }).catch(() => {}); // Navigation can close the actor before the lookup finishes.
    }
  }

  drag(box, link, item) {
    // Use pointer capture for internal moves. Native link drags can leave the
    // window or be handed off to the desktop before a tile receives the drop.
    let start, target, moved = false;
    const clearTarget = () => {
      if (target) delete target.dataset.drop;
      target = null;
    };
    const finish = () => {
      clearTarget();
      box.classList.remove("dragging");
      start = null;
    };
    link.addEventListener("click", event => {
      if (moved && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      moved = false;
    }, true);
    this.on(link, event => {
      if (event.button !== 0 || !event.isPrimary) return;
      moved = false;
      start = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
      link.setPointerCapture(event.pointerId);
    }, "pointerdown");
    this.on(link, event => {
      if (start?.pointer !== event.pointerId) return;
      const { clientX: x, clientY: y } = event;
      if (!moved && Math.hypot(x - start.x, y - start.y) < 6) return;
      moved = true;
      box.classList.add("dragging");
      clearTarget();
      const pin = this.view.elementFromPoint(x, y)?.closest(".pin[data-id]");
      if (!pin || pin === box) return;
      const rect = pin.getBoundingClientRect();
      const ratio = (x - rect.left) / rect.width;
      target = pin;
      target.dataset.drop = !item.items && ratio > .25 && ratio < .75
        ? "inside" : ratio < .5 ? "before" : "after";
    }, "pointermove");
    this.on(link, finish, "lostpointercapture");
    this.on(link, finish, "pointercancel");
    this.on(link, async event => {
      if (start?.pointer !== event.pointerId) return;
      const destination = target?.dataset.id;
      const position = target?.dataset.drop;
      finish();
      if (!moved || !destination) return;
      const id = this.contentWindow.crypto.randomUUID();
      const tiles = drop(this.state.tiles, item.id, destination, position, id);
      await this.save({ tiles });
      if (tiles.some(t => t.id === id)) this.folder(id);
    }, "pointerup");
  }

  folder(id) {
    this.folderId = id;
    this.show("folder");
    this.renderFolder();
    this.$("#folderName").select();
  }

  renderFolder() {
    const folder = this.state.tiles.find(t => t.id === this.folderId);
    if (!folder) return this.show(null);
    this.$("#folderName").value = folder.title;
    const count = folder.items.length;
    const group = this.$("#openGroup");
    group.disabled = count > 20;
    group.textContent = count > 20 ? "Open up to 20 links at once"
      : (this.groups ? "Open as tab group (" : "Open all tabs (") + count + ")";
    this.$("#openPair").hidden = count !== 2 || !this.splitView;
    const list = this.$("#members");
    list.replaceChildren();
    for (const site of folder.items) {
      const row = this.row(site);
      row.append(this.button("Edit", () => this.edit(site, false, folder.id)),
        this.button("Move out", () => this.save({ tiles: drop(this.state.tiles, site.id) })));
      list.append(row);
    }
  }

  edit(item, bookmark = false, folder = "") {
    this.editing = item;
    this.bookmarkOnly = bookmark;
    this.inFolder = folder;
    this.show("editor");
    this.$("#heading").textContent = bookmark ? "Add bookmark" : item ? "Edit site" : "Add site";
    this.$("#url").value = item?.url ?? "";
    this.$("#title").value = item?.title ?? "";
    this.$("#saveBookmark").checked = false;
    this.$("#also").hidden = bookmark;
    this.$("#order").hidden = this.$("#unpin").hidden = !item;
    const destination = this.$("#destination");
    destination.replaceChildren();
    const option = (value, title) => {
      const opt = this.node("option", "", title);
      opt.value = value;
      destination.append(opt);
    };
    option("", "Home");
    for (const tile of this.state.tiles) if (tile.items) option(tile.id, tile.title);
    this.$("#location").hidden = bookmark || destination.length === 1;
    destination.value = folder;
    this.$("#url").focus();
  }

  bindEditor() {
    for (const [id, by] of [["earlier", -1], ["later", 1]]) {
      this.on("#" + id, async () => {
        await this.save({ tiles: shift(this.state.tiles, this.editing.id, by) });
        this.show(null);
      });
    }
    this.on("#unpin", async () => {
      await this.save({ tiles: remove(this.state.tiles, this.editing.id) });
      this.show(null);
    });
    this.on("#siteForm", async e => {
      e.preventDefault();
      let url;
      try { url = webURL(this.$("#url").value); }
      catch { return this.notify("Enter an HTTP or HTTPS address without login details."); }
      const title = this.$("#title").value.trim() || new URL(url).hostname.slice(0, 100);
      const site = { title, url, id: this.editing?.id ?? this.contentWindow.crypto.randomUUID() };
      if (!this.bookmarkOnly) {
        let tiles = this.state.tiles;
        const duplicate = findSite(tiles, url);
        if (duplicate && duplicate.id !== site.id) return this.notify("That site is already pinned.");
        const destination = this.$("#destination").value;
        if (this.editing) {
          if (!findSite(tiles, this.editing.url)) return this.notify("The pin changed in another tab. Reopen it.");
          const replace = t => t.id === site.id ? site : t;
          tiles = tiles.map(t => t.items ? { ...t, items: t.items.map(replace) } : replace(t));
        } else tiles = [...tiles, site];
        if (this.inFolder !== destination || (!this.editing && destination)) {
          tiles = drop(tiles, site.id, destination, "inside");
        }
        await this.save({ tiles });
      }
      if (this.bookmarkOnly || this.$("#saveBookmark").checked) {
        try {
          await this.sendQuery("Bookmark", { url, title });
        } catch (error) {
          if (this.bookmarkOnly) throw error;
          this.show(null);
          return this.notify("Site pinned. The bookmark couldn’t be saved.");
        }
      }
      if (this.bookmarkOnly) await this.library();
      else this.show(null);
    }, "submit");
  }

  row(site) {
    const row = this.node("div", "row");
    const link = this.node("a", "", site.title);
    link.href = site.url;
    link.title = site.url;
    link.append(this.node("small", "", new URL(site.url).hostname));
    row.append(link);
    return row;
  }

  async library() {
    this.show("library");
    this.$("#search").value = "";
    this.$("#search").focus();
    await this.search();
  }

  async search() {
    const text = this.$("#search").value.trim();
    const result = await this.sendQuery("Bookmarks", text);
    if (this.$("#search").value.trim() !== text) return;
    this.results = result;
    this.renderResults();
  }

  renderResults() {
    const results = this.$("#results");
    results.replaceChildren();
    for (const site of this.results ?? []) {
      const row = this.row(site);
      const match = findSite(this.state.tiles, site.url);
      row.append(this.button(match ? "Unpin" : "Pin to home", async () => {
        const tiles = match ? remove(this.state.tiles, match.id)
          : [...this.state.tiles, { ...site, id: this.contentWindow.crypto.randomUUID() }];
        await this.save({ tiles });
      }));
      results.append(row);
    }
    if (!results.childElementCount) results.append(this.node("p", "", "No matching bookmarks."));
  }
}
