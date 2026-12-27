import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const config = readFileSync(new URL("../ui/home/crust.cfg", import.meta.url), "utf8");
const pool = "dom.ipc.processCount.webIsolated";
const prelaunch = "dom.ipc.processPrelaunch.enabled";
const preload = "browser.newtab.preload";
const cache = "browser.startup.homepage.abouthome_cache.enabled";
const renderer = "browser.newtabpage.activity-stream.selfLoading.enabled";
const js = "javascript.options.mem.";
const nursery = js + "nursery.max_kb";
const growth = js + "gc_high_frequency_small_heap_growth";
const threshold = js + "gc_allocation_threshold_mb";
const defaults = { [pool]: 4, [nursery]: 65536, [growth]: 300, [threshold]: 27 };
const leanDefaults = { [pool]: 2, [preload]: false, [prelaunch]: false, [cache]: false,
  [renderer]: false, [nursery]: 16384, [growth]: 200, [threshold]: 20 };

// Exercise the actual profile gate and default branch writes in AutoConfig.
function startup({ marked = true, safe = false, lean = true, values = {}, locked = [] } = {}) {
  const writes = {};
  const set = (name, value) => { writes[name] = value; };
  const profile = { append() {}, isFile: () => marked };
  const prefs = {
    getBoolPref(name, fallback) { return name === "crust.memory.lean" ? lean : fallback; },
    getIntPref: (key, fallback) => values[key] ?? defaults[key] ?? fallback,
    prefIsLocked: name => locked.includes(name),
    getDefaultBranch: () => ({ setBoolPref: set, setIntPref: set, getIntPref: prefs.getIntPref }),
  };
  const protocol = { setSubstitution() {}, QueryInterface() { return this; } };
  const Services = {
    appinfo: { inSafeMode: safe, platformVersion: "153" }, prefs,
    dirsvc: { get: () => profile }, obs: { addObserver() {} },
    io: { getProtocolHandler: () => protocol, newFileURI() {} },
  };
  const ChromeUtils = {
    importESModule: () => ({ registerBranding() {} }), registerWindowActor() {},
  };
  vm.runInNewContext(config, {
    Services, ChromeUtils, Components: { interfaces: {} },
    console: { error(message, error) { throw error; } },
  });
  return writes;
}

test("only Crust profiles in normal startup use lower process defaults", () => {
  assert.deepEqual(startup(), leanDefaults);
  for (const options of [{ marked: false }, { lean: false }, { safe: true }]) {
    assert.deepEqual(startup(options), {});
  }
});

test("never raise a lower default or overwrite a locked preference", () => {
  assert.deepEqual(startup({ values: { [pool]: 1, [nursery]: 8192, [growth]: 180, [threshold]: 12 },
    locked: [preload, renderer] }), { [prelaunch]: false, [cache]: false });
  assert.deepEqual(startup({ locked: Object.keys(leanDefaults) }), {});
});

test("avoid a nursery or heap growth ceiling below the configured floor", () => {
  const writes = startup({ values: { [js + "nursery.min_kb"]: 32768,
    [js + "gc_high_frequency_large_heap_growth"]: 250 } });
  assert.equal(writes[nursery], undefined);
  assert.equal(writes[growth], undefined);
  assert.equal(writes[threshold], 20);
});

// Load the window actor with its browser imports stubbed. Only the early
// renderer decision runs, before the profile or any UI controls are needed.
const actor = readFileSync(new URL("../ui/home/CrustHomeChild.sys.mjs", import.meta.url), "utf8");

async function page({ uri = "about:home", privateId = 0, root = true, known = true, renderer = false } = {}) {
  let cleared = false;
  const body = {
    classList: { contains: name => name === "activity-stream" },
    querySelector: selector => selector === ":scope > div#root:empty" && root,
    children: [{ matches: () => known }],
    replaceChildren() { cleared = true; },
  };
  const doc = {
    documentURI: uri, nodePrincipal: { originAttributes: { privateBrowsingId: privateId } },
    body, readyState: "interactive",
    addEventListener(type, callback) {
      assert.equal(type, "readystatechange");
      callback();
    },
  };
  const Child = vm.runInNewContext(actor.slice(actor.indexOf("function prepareHome("))
    .replace("export class CrustHomeChild", "class CrustHomeChild") + "\nCrustHomeChild", {
      JSWindowActorChild: class { document = doc; },
      Services: { prefs: { getBoolPref: key => key === renderer } },
    });
  await new Child().handleEvent({ type: "DOMDocElementInserted" });
  return cleared;
}

test("light Home retires only an empty, known Firefox placeholder on a regular start page", async () => {
  assert.equal(await page(), true);
  assert.equal(await page({ uri: "about:newtab" }), true);
  for (const options of [{ uri: "https://example.org/" }, { uri: "about:privatebrowsing" }, { privateId: 1 },
    { root: false }, { known: false }, { renderer: "browser.newtabpage.activity-stream.selfLoading.enabled" },
    { renderer: "browser.newtabpage.activity-stream.remote-renderer.enabled" }]) {
    assert.equal(await page(options), false);
  }
});
