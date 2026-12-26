import test from "node:test";
import assert from "node:assert/strict";
import { newer, latest, due, checkReleases } from "../ui/home/updates.mjs";

const release = (tag_name, draft = false) => ({ tag_name, draft, prerelease: true });

test("select the newest numbered release including previews and ignore drafts", () => {
  assert.equal(latest([release("v0.4.1"), release("v0.10.0"), release("v0.9.7"),
    release("v1.0.0", true), null, release("v0.11.0-rc"), release("v01.0.0")]), "0.10.0");
  assert.throws(() => latest([{ tag_name: "v1.2.3" }, release("https://example.org")]));
  assert.throws(() => latest({ message: "invalid" }));
  assert.equal(newer("0.4.0", "0.4.0"), false);
  assert.equal(newer("0.4.1", "0.4.0"), true);
  assert.equal(newer("0.10.0", "0.9.99"), true);
  assert.equal(newer("1.0.0", "0.99.99"), true);
  assert.equal(newer("0.4.99", "0.5.0"), false);
  assert.equal(newer("javascript:alert(1)", "0.4.0"), false);
});

test("daily requests require opt-in and respect the last attempt across restarts", () => {
  assert.equal(due(false, 0), false);
  assert.equal(due(true, 0), true);
  assert.equal(due(true, 100, 86400099), false);
  assert.equal(due(true, 100, 86400100), true);
  assert.equal(due(true, 100, 99), true);
});

test("the notifier contacts only the project feed and never follows asset links", async () => {
  let calls = 0;
  const version = await checkReleases(async (url, options) => {
    calls++;
    assert.equal(url, "https://api.github.com/repos/y4ylop/Crust/releases?per_page=20");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.referrerPolicy, "no-referrer");
    return { ok: true, json: async () => [{ ...release("v0.4.1"), html_url: "https://other.example" }] };
  });
  assert.equal(version, "0.4.1");
  assert.equal(calls, 1);
  await assert.rejects(checkReleases(async () => ({ ok: false })));
  await assert.rejects(checkReleases(async () => { throw new Error("offline"); }));
});
