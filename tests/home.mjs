import test from "node:test";
import assert from "node:assert/strict";
import {
  backup, restore, webURL, validate, initial, drop, sites, shift, remove, findSite, cssAllowed, accent,
} from "../ui/home/model.mjs";

const tile = id => ({ id, title: id.toUpperCase(), url: "https://" + id + ".example/" });
const tiles = ["a", "b", "c", "d"].map(tile);
const ids = list => list.map(t => t.id).join("");

test("canonicalizes sites and rejects non-web addresses and credentials", () => {
  assert.equal(webURL(" EXAMPLE.org "), "https://example.org/");
  assert.equal(webURL("localhost:8000/docs"), "https://localhost:8000/docs");
  assert.equal(webURL("http://example.org"), "http://example.org/");
  for (const input of ["", "javascript:alert(1)", "data:text/html,test", "file:///tmp/test",
    "about:config", "https://user:pass@example.org/", "https://exa\nmple.org/"]) {
    assert.throws(() => webURL(input));
  }
});

test("group, insert, rename, reorder, move out and unpin without losing neighbors", () => {
  let result = drop(tiles, "a", "b", "inside", "folder");
  assert.equal(ids(result), "foldercd");
  result[0].title = "Study";
  result = drop(result, "c", "folder", "inside");
  assert.equal(result[0].title, "Study");
  assert.equal(ids(result[0].items), "bac");
  assert.equal(findSite(result, tiles[0].url).title, "A");
  result = shift(result, "b", 1);
  assert.equal(ids(sites(result)), "abcd");
  result = drop(result, "a");
  assert.equal(ids(result), "folderda");
  result = remove(remove(result, "b"), "c");
  assert.equal(ids(result), "da");
  assert.equal(ids(tiles), "abcd");
  validate({ ...initial(), tiles: result });
});

test("edges reorder pins and folders cannot be nested", () => {
  assert.equal(ids(drop(tiles, "a", "c", "after")), "bcad");
  assert.equal(ids(drop(tiles, "d", "b", "before")), "adbc");
  const group = drop(tiles, "a", "b", "inside", "folder");
  assert.deepEqual(drop(group, "folder", "c", "inside"), group);
  assert.deepEqual(drop(group, "b", "folder", "inside"), group);
  assert.equal(ids(drop(group, "folder", "c", "after")), "cfolderd");
});

test("stored data accepts independent wallpapers and rejects invalid structures", () => {
  const state = { ...initial(), tiles, auto: true, night: { type: "solid", color: "#141419" } };
  assert.deepEqual(validate(JSON.parse(JSON.stringify(state))), state);
  for (const patch of [{ tiles: [...tiles, tiles[1]] }, { day: { type: "file" } },
    { tiles: [{ ...tiles[0], url: "data:,test" }] }, { css: "@import 'https://example.org'" },
    { night: { type: "image", color: "#112233", data: "data:image/svg+xml,hello" } },
    { tiles: [{ id: "group", title: "Group", items: [] }] }, { font: "bad" }]) {
    assert.throws(() => validate({ ...state, ...patch }));
  }
});

test("CSS stays local to the wallpaper and tiles", () => {
  assert.ok(cssAllowed(".tile { border-radius: 50% } .label { color: #fff }"));
  for (const rule of ["@import 'x';", ".tile{background:URL(test)}",
    ":host {display:none}", ".tile { background: image-set('a' 1x) }", ".tile {color:var(--x)}",
    ".tile { background:u\\72l(x) }"]) assert.equal(cssAllowed(rule), false);
});

test("accents remain valid for black, white, photographs and presets", () => {
  for (const bg of [initial().night, initial().day, { type: "image", color: "#1abc9c" },
    { type: "solid", color: "#000000" }, { type: "solid", color: "#ffffff" }]) {
    assert.match(accent(bg, true), /^#[a-f0-9]{6}$/);
    assert.notEqual(accent(bg, true), accent(bg, false));
  }
});

test("Home exports round-trip folders and theme files keep the recipient's links", () => {
  const state = { ...initial(), tiles: drop(tiles, "a", "b", "inside", "f"),
    day: { type: "solid", color: "#001122" }, clock: true, css: ".brand {color:red}" };
  const home = JSON.parse(JSON.stringify(backup(state, "home")));
  const theme = JSON.parse(JSON.stringify(backup(state, "theme")));
  assert.deepEqual(restore(home, initial()), state);
  assert.equal(JSON.stringify(theme).includes(".example"), false);
  assert.deepEqual(restore(theme, { ...initial(), tiles }), { ...state, tiles });
  assert.equal(state.tiles.length, 3);
});

test("malformed backups cannot overwrite pins or load arbitrary resources", () => {
  const home = backup({ ...initial(), tiles }, "home");
  const theme = backup(initial(), "theme");
  for (const patch of [null, { ...theme, version: 2 }, { ...home, kind: "theme" },
    { ...theme, kind: "home" }, { ...home, kind: "extension" }, { ...theme, unknown: 1 },
    { ...home, state: { ...home.state, css: "@import 'x'" } },
    { ...theme, state: { ...theme.state, day: { type: "dunes", data: "x" } } },
    { ...home, state: { ...home.state, tiles: [{ ...tiles[0], extra: 5 }] } },
    { ...theme, state: { ...theme.state, day: { type: "solid", color: ["#012345"] } } }]) {
    assert.throws(() => restore(patch, initial()));
  }
});
