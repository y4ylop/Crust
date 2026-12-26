import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const config = readFileSync(new URL("../ui/home/crust.cfg", import.meta.url), "utf8");
const pool = "dom.ipc.processCount.webIsolated";
const prelaunch = "dom.ipc.processPrelaunch.enabled";
const preload = "browser.newtab.preload";

// Exercise the actual profile gate and default branch writes in AutoConfig.
function startup({ marked = true, safe = false, lean = true, limit = 4, locked = [] } = {}) {
  const writes = {};
  const set = (name, value) => { writes[name] = value; };
  const profile = { append() {}, isFile: () => marked };
  const prefs = {
    getBoolPref(name, fallback) { return name === "crust.memory.lean" ? lean : fallback; },
    prefIsLocked: name => locked.includes(name),
    getDefaultBranch: () => ({ setBoolPref: set, setIntPref: set, getIntPref: () => limit }),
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
  assert.deepEqual(startup(), { [pool]: 2, [preload]: false, [prelaunch]: false });
  for (const options of [{ marked: false }, { lean: false }, { safe: true }]) {
    assert.deepEqual(startup(options), {});
  }
});

test("never raise a smaller process limit or overwrite locked preferences", () => {
  assert.deepEqual(startup({ limit: 1, locked: [preload] }), { [prelaunch]: false });
  assert.deepEqual(startup({ locked: [pool, prelaunch] }), { [preload]: false });
});
