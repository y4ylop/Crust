// The same choices drive the key handler, shortcut editor and Home hints.
// Limit bindings to chords outside the usual Firefox navigation shortcuts.
export const actions = {
  commands: "Commands",
  spaces: "Workspaces",
  next: "Next workspace",
  focus: "Focus mode",
  memory: "Sleeping tabs",
  privacy: "Privacy dashboard",
};
export const defaults = {
  commands: "Ctrl+Shift+Space",
  spaces: "Alt+Shift+W",
  next: "Alt+Shift+N",
  focus: "Alt+Shift+F",
  memory: "Alt+Shift+M",
  privacy: "Alt+Shift+P",
};
export const choices = ["", ...Object.values(defaults),
  ...["C", "D", "G", "J", "K", "L", "S", "T"].map(key => "Alt+Shift+" + key)];

export function bindings(source) {
  try {
    const candidate = JSON.parse(source);
    const keys = Object.keys(defaults).map(id => candidate[id]);
    const used = keys.filter(Boolean);
    if (keys.every(key => choices.includes(key)) && used.length === new Set(used).size) {
      return Object.fromEntries(Object.keys(defaults).map(id => [id, candidate[id]]));
    }
  } catch { /* A missing or damaged preference falls back to standard keys. */ }
  return { ...defaults };
}

export function shortcut(event, map) {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.metaKey ||
      !event.shiftKey || event.ctrlKey === event.altKey || event.getModifierState?.("AltGraph")) return;
  const code = event.code === "Space" ? "Space" : /^Key[A-Z]$/.test(event.code) ? event.code[3] : "";
  if (!code) return;
  const chord = (event.ctrlKey ? "Ctrl" : "Alt") + "+Shift+" + code;
  return Object.keys(defaults).find(id => map[id] === chord);
}

export function workspaceName(input) {
  return typeof input === "string" && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(input)
    ? input.trim().replace(/ +/g, " ").slice(0, 48) : "";
}

export function matches(rows, input) {
  const words = input.toLowerCase().trim().split(/\s+/);
  return rows.filter(row => {
    const text = [row.title, row.detail, row.tags].join(" ").toLowerCase();
    return words.every(word => text.includes(word));
  });
}

// Save only the exact web host. Paths, credentials, ports and queries never
// enter the preference. Subdomains have their own entries.
export function webHost(spec) {
  try {
    const url = new URL(spec);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.hostname.toLowerCase().replace(/\.$/, "");
    }
  } catch { /* No host for an invalid address. */ }
  return "";
}

export function validHost(host) {
  return typeof host === "string" && host.length > 0 && host.length <= 253 &&
    !host.includes("*") && webHost("https://" + host + "/") === host;
}

export function awakeSites(raw) {
  try {
    const hosts = JSON.parse(raw);
    if (Array.isArray(hosts)) {
      return new Set(hosts.filter(validHost));
    }
  } catch { /* Use an empty set for a damaged preference. */ }
  return new Set();
}

// Keep the decision independent of the tab objects so every guard can be tested.
export function sleepReason(info, minutes, now = Date.now()) {
  if (info.selected || info.split) return "In view";
  if (info.pinned) return "Pinned";
  if (info.pending) return "Sleeping";
  if (info.exempt) return "Keep awake";
  if (!info.web || !info.ready || info.protected) return "Protected";
  if (info.media || info.sharing) return "Media or call";
  if (!Number.isFinite(info.lastUsed) || now - info.lastUsed < minutes * 60000) return "Recently used";
  return "";
}

export const intervals = [0, 5, 10, 15, 30, 60, 120];

// An explicit Off in a pre-0.6 profile must survive the upgrade.
export const defaultSleepMinutes = 5;
export function sleepMinutes(value = defaultSleepMinutes) {
  return intervals.includes(value) ? value : 0;
}

export function sessionGuard(state, automatic) {
  if (!Array.isArray(state?.entries)) return "Session unavailable";
  const active = state.entries[state.index - 1];
  if (!active?.url || !/^https?:\/\//i.test(active.url)) return "Session unavailable";
  if (state.formdata || state.entries.some(entry => entry.formdata)) return "Form data detected";
  if (active.postdata_b64 || active.postdata) return "Form submission";
  // Firefox does not store all edits in formdata (e.g. contenteditable).
  // Leave interacted-with pages alone on automatic passes.
  if (automatic && active.hasUserInteraction !== false) return "Page interaction";
  return "";
}

export function breakdown(events) {
  const counts = new Map();
  for (const [category, count] of events) {
    if (!Number.isSafeInteger(count) || count <= 0) continue;
    const key = category || "Other";
    counts.set(key, (counts.get(key) || 0) + count);
  }
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return { rows, total: rows.reduce((sum, [, n]) => sum + n, 0) };
}
