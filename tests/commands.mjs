import test from "node:test";
import assert from "node:assert/strict";
import {
  webHost, awakeSites, bindings, choices, defaults, shortcut, matches, workspaceName, sleepReason, sleepMinutes, sessionGuard, intervals, breakdown,
} from "../ui/home/commands.mjs";

test("shortcut maps round-trip, support Off, and reject collisions or unexpected keys", () => {
  const custom = { ...defaults, commands: "Alt+Shift+J", spaces: "", privacy: "" };
  assert.deepEqual(bindings(JSON.stringify(custom)), custom);
  for (const value of ["", "null", "[]", "{", JSON.stringify({ ...custom, next: custom.focus }),
    JSON.stringify({ ...custom, commands: "Ctrl+W" })]) {
    assert.deepEqual(bindings(value), defaults);
  }
  assert.equal(new Set(choices).size, choices.length);
  assert.deepEqual(bindings(JSON.stringify({ ...defaults, open: "Alt+Shift+K" })), defaults);
});

test("keyboard shortcuts respect composition, modifier combinations and disabled actions", () => {
  const space = { code: "Space", shiftKey: true, ctrlKey: true, altKey: false };
  const focus = { ...space, code: "KeyF", ctrlKey: false, altKey: true };
  assert.equal(shortcut(space, defaults), "commands");
  assert.equal(shortcut(focus, defaults), "focus");
  assert.equal(shortcut(focus, { ...defaults, focus: "" }), undefined);
  for (const other of [{ isComposing: true }, { repeat: true }, { metaKey: true },
    { defaultPrevented: true }, { altKey: true }, { ctrlKey: false }, { shiftKey: false },
    { getModifierState: () => true }, { code: "KeyW" }]) {
    assert.equal(shortcut({ ...space, ...other }, defaults), undefined);
  }
});

test("workspace names allow multiple scripts but reject control characters", () => {
  assert.equal(workspaceName("  Read    later "), "Read later");
  assert.equal(workspaceName("الدراسة"), "الدراسة");
  for (const name of ["  ", "a\nb", "test\u202e", 1]) assert.equal(workspaceName(name), "");
  assert.equal(workspaceName("X".repeat(80)).length, 48);
});

test("search matches all words across labels, host names and workspace names", () => {
  const rows = [{ title: "Read this", detail: "Study · docs.rs", tags: "tab" },
    { title: "Sleeping tabs", tags: "memory" }];
  assert.deepEqual(matches(rows, "   "), rows);
  assert.deepEqual(matches(rows, " DOCS  study "), [rows[0]]);
  assert.deepEqual(matches(rows, "MEMORY"), [rows[1]]);
  assert.deepEqual(matches(rows, "docs memory"), []);
});

test("sleep is conservative, even when requested manually", () => {
  const idle = { web: true, ready: true, lastUsed: 10 };
  for (const key of ["selected", "split", "pinned", "pending", "exempt", "protected", "media", "sharing"]) {
    assert.ok(sleepReason({ ...idle, [key]: true }, 0), key);
  }
  assert.ok(sleepReason({ ...idle, ready: false }, 0));
  assert.ok(sleepReason({ ...idle, web: false }, 0));
  assert.ok(sleepReason({ ...idle, lastUsed: NaN }, 0));
  for (const minutes of intervals) {
    const end = idle.lastUsed + minutes * 60000;
    assert.ok(sleepReason(idle, minutes, end - 1));
    assert.equal(sleepReason(idle, minutes, end), "");
  }
});

test("privacy totals combine categories and omit invalid counters", () => {
  const events = [["Tracking cookies", 2], ["Fingerprinters", 1], ["Tracking cookies", 7],
    ["Fingerprinters", 2], [undefined, 1], ["invalid", 0], ["invalid", NaN], ["invalid", -8]];
  assert.deepEqual(breakdown(events), {
    total: 13, rows: [["Tracking cookies", 9], ["Fingerprinters", 3], ["Other", 1]],
  });
  assert.deepEqual(breakdown([]), { total: 0, rows: [] });
});

test("sleep defaults to five minutes and keeps existing choices", () => {
  assert.equal(sleepMinutes(), 5);
  for (const minutes of [0, 5, 10, 15, 30, 60, 120]) assert.equal(sleepMinutes(minutes), minutes);
  for (const invalid of [-1, 1, 7, "5", true, null, NaN, Infinity]) assert.equal(sleepMinutes(invalid), 0);
});

test("a tab needs a restorable web entry with no recorded draft", () => {
  const visit = { url: "https://example.org/article", hasUserInteraction: false };
  const state = { entries: [visit], index: 1 };
  for (const automatic of [false, true]) {
    assert.equal(sessionGuard(state, automatic), "");
    for (const invalid of [null, {}, { ...state, index: 2 }, { ...state, formdata: {} },
      { entries: [{ ...visit, formdata: {} }, visit], index: 2 },
      ...[{ url: "about:config" }, { postdata_b64: "data" }, { postdata: "data" }]
        .map(extra => ({ ...state, entries: [{ ...visit, ...extra }] }))]) {
      assert.ok(sessionGuard(invalid, automatic));
    }
  }
});

test("automatic sleep skips interactions and unknown interaction state", () => {
  for (const hasUserInteraction of [true, undefined]) {
    const state = { index: 2, entries: [{}, { url: "http://example.org", hasUserInteraction }] };
    assert.ok(sessionGuard(state, true));
    assert.equal(sessionGuard(state, false), "");
  }
});

test("Keep awake stores exact hostnames without credentials, ports, queries or paths", () => {
  assert.equal(webHost("https://me:password@Mail.Example.org:8443/chat?key=private#p"), "mail.example.org");
  assert.equal(webHost("http://[::1]:8080"), "[::1]");
  assert.equal(webHost("https://example.org./"), "example.org");
  assert.equal(webHost("https://bücher.example"), "xn--bcher-kva.example");
  for (const url of ["about:privatebrowsing", "file:///draft", "moz-extension://test", "garbage"]) {
    assert.equal(webHost(url), "");
  }
  const sites = awakeSites('["mail.example.org","mail.example.org","[::1]"]');
  assert.equal(sites.size, 2);
  assert.ok(sites.has(webHost("http://mail.example.org/")));
  for (const host of ["example.org", "other.mail.example.org", "mail.example.org.evil"]) {
    assert.equal(sites.has(host), false);
  }
});

test("invalid preferences cannot become wildcard exceptions", () => {
  for (const raw of ["", "null", "{}", "broken", '[null, 5, "x/p", "host:1", "*", "*.site", ""]']) {
    assert.equal(awakeSites(raw).size, 0);
  }
  const tab = { web: true, ready: true, lastUsed: 0, exempt: true };
  assert.equal(sleepReason(tab, 5, 360000), "Keep awake");
  assert.equal(sleepReason(tab, 0, 360000), "Keep awake");
  assert.equal(sleepReason({ ...tab, exempt: false }, 5, 360000), "");
});
