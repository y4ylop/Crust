// Pure transformations shared by the page, the parent process and the tests.
export function initial() {
  return {
    tiles: [], day: { type: "dunes" }, night: { type: "night" },
    auto: false, glass: false, clean: false, match: false, clock: false,
    font: "system", format: "local", css: "",
  };
}

export function webURL(input) {
  if (typeof input !== "string" || input.length > 4096 || /[\x00-\x1f]/.test(input)) {
    throw new Error("Enter a web address.");
  }
  let raw = input.trim();
  if (!/^[a-z][a-z\d+.\-]*:/i.test(raw) || /^[\w.-]+:\d+(\/|$)/.test(raw)) {
    raw = "https://" + raw;
  }
  const url = new URL(raw);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password ||
      url.href.length > 4096) {
    throw new Error("Use an HTTP or HTTPS link without login details.");
  }
  return url.href;
}

export const sites = tiles => tiles.flatMap(tile => tile.items ?? [tile]);
export const findSite = (tiles, url) => sites(tiles).find(site => site.url === url);

export function remove(tiles, id) {
  return tiles.filter(tile => tile.id !== id).map(tile => {
    if (!tile.items) return tile;
    return { ...tile, items: tile.items.filter(site => site.id !== id) };
  }).filter(tile => !tile.items || tile.items.length);
}

// Drop in a tile's center to group, or use either edge to reorder.
export function drop(tiles, id, target, position, folderId) {
  if (target === id) return tiles;
  const source = tiles.find(tile => tile.id === id) ?? sites(tiles).find(site => site.id === id);
  const dest = tiles.find(tile => tile.id === target);
  if (!source || (target && !dest) || (position === "inside" && source.items)) return tiles;
  if (dest?.items?.includes(source) && position === "inside") return tiles;
  const result = remove(tiles, id);
  let index = result.findIndex(tile => tile.id === target);
  if (index === -1) return [...result, source];
  if (position === "inside") {
    result[index] = dest.items ? { ...dest, items: [...dest.items, source] }
      : { id: folderId, title: "New folder", items: [dest, source] };
  } else {
    if (position === "after") index++;
    result.splice(index, 0, source);
  }
  return result;
}

export function shift(tiles, id, offset) {
  const copy = [...tiles];
  const i = copy.findIndex(tile => tile.id === id);
  if (i === -1) return copy.map(tile => tile.items
    ? { ...tile, items: shift(tile.items, id, offset) } : tile);
  if (copy[i + offset]) [copy[i], copy[i + offset]] = [copy[i + offset], copy[i]];
  return copy;
}

export function cssAllowed(text) {
  // Local styles only. Reject at-rules, escapes, comments, resource functions
  // and selectors that can style the host outside the customization surface.
  return typeof text === "string" && text.length <= 16000 &&
    !/[@\\]|\/\*|:host|::(?:slotted|part)|(?:url|image|image-set|element|paint|src|var|attr)\s*\(/i.test(text);
}

export function validate(value) {
  const check = ok => { if (!ok) throw new Error("Invalid Crust Home settings"); };
  check(fields(value, Object.keys(initial())));
  for (const key of ["auto", "clean", "glass", "match", "clock"]) {
    check(typeof value[key] === "boolean");
  }
  check(["system", "serif", "mono"].includes(value.font));
  check(["local", "12", "24"].includes(value.format));
  check(cssAllowed(value.css));
  for (const bg of [value.day, value.night]) {
    check(fields(bg, bg?.type === "image" ? ["type", "color", "data"] :
      bg?.type === "solid" ? ["type", "color"] : ["type"]));
    check(["dunes", "tide", "night", "solid", "image"].includes(bg.type));
    if (bg.type === "solid" || bg.type === "image") {
      check(typeof bg.color === "string" && /^#[\da-f]{6}$/i.test(bg.color));
    }
    if (bg.type === "image") {
      check(typeof bg.data === "string" && bg.data.length < 4200000 &&
        /^data:image\/jpeg;base64,[a-z\d+/]+=*$/i.test(bg.data));
    }
  }
  const ids = new Set(), urls = new Set();
  function tile(item, nested) {
    check(fields(item, ["id", "title", item?.items ? "items" : "url"]));
    check(typeof item.id === "string" && /^[a-z\d-]{1,64}$/i.test(item.id) && !ids.has(item.id));
    ids.add(item.id);
    check(typeof item.title === "string" && item.title.trim() && item.title.length <= 100);
    if (item.items) {
      check(!nested && Array.isArray(item.items) && item.items.length && !("url" in item));
      for (const site of item.items) tile(site, true);
    } else {
      check(webURL(item.url) === item.url && !urls.has(item.url));
      urls.add(item.url);
    }
  }
  check(Array.isArray(value.tiles));
  for (const item of value.tiles) tile(item, false);
  check(ids.size <= 500);
  return value;
}

export const swatch = bg => ({
  dunes: "#de7246", tide: "#267a91", night: "#9189ea",
})[bg.type] ?? bg.color;

function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
export function isLight(color) {
  const [r, g, b] = rgb(color);
  return r * .299 + g * .587 + b * .114 > 146;
}

export function accent(bg, dark) {
  // Keep the wallpaper hue while moving very bright or dark colors away
  // from the panel surface. The same accent is used for filled buttons.
  const values = rgb(swatch(bg));
  const luminance = channels => channels.reduce((total, v, i) => {
    const c = v / 255;
    const linear = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    return total + linear * [.2126, .7152, .0722][i];
  }, 0);
  const target = dark ? .52 : .156;
  const lighter = luminance(values) < target;
  let lo = 0, hi = 1, result = values;
  for (let step = 0; step < 10; step++) {
    const t = (lo + hi) / 2;
    result = values.map(v => Math.round(v + ((lighter ? 255 : 0) - v) * t));
    if ((luminance(result) < target) === lighter) lo = t;
    else hi = t;
  }
  return "#" + result.map(v => v.toString(16).padStart(2, "0")).join("");
}

// A theme carries both wallpapers and local CSS. Only a Home backup has links.
export function backup(state, kind) {
  const copy = { ...validate(state) };
  if (kind === "theme") delete copy.tiles;
  else if (kind !== "home") throw new Error("Unknown backup type");
  return { version: 1, kind, state: copy };
}

export function restore(file, current) {
  if (!fields(file, ["version", "kind", "state"]) || file.version !== 1 ||
      !["theme", "home"].includes(file.kind) || !file.state ||
      typeof file.state !== "object" || Array.isArray(file.state) ||
      Object.hasOwn(file.state, "tiles") !== (file.kind === "home")) {
    throw new Error("Invalid Crust Home file");
  }
  return validate(file.kind === "theme" ? { ...file.state, tiles: current.tiles } : file.state);
}

function fields(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}
