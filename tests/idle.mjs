import test from "node:test";
import assert from "node:assert/strict";
import { IdleCleanup, busyWindow } from "../ui/home/idle.mjs";

function fixture() {
  const state = { time: 0, automatic: true, safe: true, tasks: [], passes: [] };
  state.cleanup = new IdleCleanup({
    now: () => state.time,
    enabled: () => state.automatic,
    safe: () => state.safe,
    dispatch: job => state.tasks.push(job),
    release: done => state.passes.push(done),
  });
  return state;
}

test("startup waits for quiet, coalesces workspace timers and rechecks input", async () => {
  const s = fixture();
  const c = s.cleanup;
  s.time = 44999;
  c.check();
  assert.equal(s.tasks.length, 0);
  s.time++;
  c.check();
  c.check();
  assert.equal(s.tasks.length, 1);
  c.activity();
  s.tasks.shift()();
  assert.equal(s.passes.length, 0);
  s.time += 45000;
  c.check();
  s.tasks.shift()();
  assert.equal(s.passes.length, 1);
  const running = c.running;
  s.passes[0]();
  assert.equal(await running, true);
  s.time += 3600000;
  c.check();
  assert.equal(s.tasks.length, 0);
});

test("disabled cleanup, a busy window or changing the preference defers the pass", () => {
  const s = fixture();
  s.time = 60000;
  s.automatic = false;
  s.cleanup.check();
  assert.equal(s.tasks.length, 0);
  s.automatic = true;
  s.cleanup.check();
  s.automatic = false;
  s.tasks.shift()();
  s.automatic = true;
  s.safe = false;
  s.cleanup.check();
  s.tasks.shift()();
  assert.equal(s.passes.length, 0);
  s.safe = true;
  s.cleanup.check();
  s.tasks.shift()();
  assert.equal(s.passes.length, 1);
});

test("a manual pass supersedes a queued pass and counts toward the cooldown", async () => {
  const s = fixture();
  const c = s.cleanup;
  s.time = 60000;
  c.check();
  const result = c.run();
  assert.equal(c.run(), result);
  s.tasks.shift()();
  assert.equal(s.passes.length, 1);
  c.retired(3);
  s.passes[0]();
  assert.equal(await result, true);
  s.time += 599999;
  c.retired();
  c.check();
  assert.equal(s.tasks.length, 0);
  s.time++;
  c.check();
  s.tasks.shift()();
  assert.equal(s.passes.length, 2);
  s.passes[1]();
  await c.running;
  c.retired(3);
  s.time += 600000;
  c.check();
  assert.equal(s.tasks.length, 0);
});

test("manual cleanup works with Firefox defaults and can recover from an unavailable service", async () => {
  const s = fixture();
  s.automatic = false;
  s.cleanup.release = () => { throw new Error("No service"); };
  assert.equal(await s.cleanup.run(), false);
  s.cleanup.release = done => done();
  assert.equal(await s.cleanup.run(), true);
});

function windowWithTabs() {
  const tab = () => ({
    hasAttribute: () => false,
    linkedBrowser: { hasAttribute: () => false, browsingContext: {
      currentWindowGlobal: { hasActivePeerConnections: () => false },
    } },
  });
  return {
    document: { querySelector: () => null }, windowUtils: {},
    webrtcUI: { browserHasStreams: () => false }, gBrowser: { tabs: [tab(), tab()] },
  };
}

test("automatic cleanup waits for background calls, playback, tools, dialogs and loads", () => {
  for (const change of [
    (w, t) => { t.soundPlaying = true; },
    (w, t) => { t.pictureinpicture = true; },
    (w, t, c) => { c.currentWindowGlobal.hasActivePeerConnections = () => true; },
    (w, t, c) => { c.mediaController = { isPlaying: true }; },
    (w, t, c) => { c.watchedByDevTools = true; },
    (w, t, c) => { c.currentWindowGlobal = null; },
    (w, t) => { t.linkedBrowser.hasAttribute = key => key === "tabmodalPromptShowing"; },
    w => { w.webrtcUI.browserHasStreams = () => true; },
    w => { w.document.fullscreenElement = {}; },
    w => { w.document.querySelector = () => ({}); },
    w => { w.windowUtils.isHandlingUserInput = true; },
    ...["busy", "devtools", "soundplaying", "sharing"].map(attr =>
      (w, t) => { t.hasAttribute = key => key === attr; }),
  ]) {
    const win = windowWithTabs();
    const tab = win.gBrowser.tabs[1];
    assert.equal(busyWindow(win), false);
    change(win, tab, tab.linkedBrowser.browsingContext);
    assert.equal(busyWindow(win), true);
  }
});

test("sleeping and closing tabs do not require a live browser", () => {
  const win = windowWithTabs();
  win.gBrowser.tabs.push({ closing: true }, { hasAttribute: key => key === "pending" });
  assert.equal(busyWindow(win), false);
});

test("one quiet startup opportunity per process, with no repeat on the minute timer", async () => {
  const s = fixture(), c = s.cleanup, timers = [];
  const schedule = (job, ms) => timers.push([job, ms]);
  c.startup(schedule);
  c.startup(schedule);
  assert.equal(timers.length, 1);
  const [job, ms] = timers.pop();
  assert.equal(ms, 18000);
  s.time = ms;
  job();
  s.tasks.shift()();
  assert.equal(s.passes.length, 1);
  s.passes[0]();
  await c.running;
  s.time = 60000;
  c.check();
  c.startup(schedule);
  assert.equal(timers.length + s.tasks.length, 0);
});

test("a busy or interrupted startup falls back to a full quiet period", () => {
  for (const reason of ["busy", "input", "late input", "manual", "disabled"]) {
    const s = fixture(), c = s.cleanup;
    let job;
    c.startup(fn => { job = fn; });
    s.time = 18000;
    if (reason === "input") c.activity();
    if (reason === "busy") s.safe = false;
    job();
    if (reason === "late input") c.activity();
    if (reason === "disabled") s.automatic = false;
    if (reason === "manual") c.run();
    s.tasks.shift()?.();
    if (reason === "manual") {
      assert.equal(s.passes.length, 1);
      continue;
    }
    assert.equal(s.passes.length, 0);
    s.safe = s.automatic = true;
    c.activity();
    s.time += 44999;
    c.check();
    assert.equal(s.tasks.length, 0);
    s.time++;
    c.check();
    s.tasks.shift()();
    assert.equal(s.passes.length, 1);
  }
});

test("Firefox defaults never schedule early cleanup", () => {
  const s = fixture();
  s.automatic = false;
  s.cleanup.startup(() => assert.fail("unexpected timer"));
});
