// A notification is the only result of a check. No asset URL, Markdown or
// executable content from the feed is passed to the browser interface.
const feed = "https://api.github.com/repos/y4ylop/Crust/releases?per_page=20";
const numbered = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const day = 86400000;

export function newer(version, installed) {
  if (!numbered.test(version) || !numbered.test(installed)) return false;
  const a = version.split(".").map(Number), b = installed.split(".").map(Number);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export function latest(releases) {
  if (!Array.isArray(releases)) throw new Error("Invalid response");
  let best = "";
  for (const entry of releases) {
    if (entry?.draft !== false || typeof entry.tag_name !== "string" || !entry.tag_name.startsWith("v")) continue;
    const version = entry.tag_name.slice(1);
    if (numbered.test(version) && (!best || newer(version, best))) best = version;
  }
  if (!best) throw new Error("No published versions");
  return best;
}

export function due(enabled, timestamp, now = Date.now()) {
  return enabled && (!Number.isFinite(timestamp) || timestamp <= 0 ||
    timestamp > now || now - timestamp >= day);
}

export async function checkReleases(request, signal) {
  const response = await request(feed, {
    credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    cache: "no-store", signal, headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error("Release lookup failed");
  return latest(await response.json());
}
