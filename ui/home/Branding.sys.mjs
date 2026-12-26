// Cosmetic changes for the isolated ESR installation. No content scripts.
import { version } from "resource://crust-home/Assets.sys.mjs";

const assets = "resource://crust-home/branding/";
const content = "chrome://branding/content/";
const about = "chrome://browser/content/aboutDialog.xhtml";
const images = {
  "about-logo.svg": "crust.svg",
  "about-logo.png": "icon256.png",
  "about-logo@2x.png": "icon256.png",
  "about-logo-private.png": "private.png",
  "about-logo-private@2x.png": "private.png",
  "about-wordmark.svg": "wordmark.svg",
  "firefox-wordmark.svg": "wordmark.svg",
};
for (const size of [16, 32, 48, 64, 128]) {
  const name = `icon${size}.png`;
  images[name] = name;
}

// Keep the registration alive for the entire process. Gecko also forwards
// these exact URI mappings to the processes rendering its built-in pages.
let registration;
export function registerBranding() {
  if (registration) return;
  const startup = Cc["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Ci.amIAddonManagerStartup);
  const overrides = Object.entries(images).map(([name, file]) =>
    ["override", content + name, assets + file]);
  overrides.push(
    ["override", "chrome://branding/locale/brand.properties", assets + "brand.properties"],
    ["override", "chrome://browser/skin/sidebar/firefox.svg", assets + "crust.svg"],
    ["override", "chrome://browser/skin/window-firefox.svg", assets + "crust.svg"],
    ["override", "chrome://global/skin/illustrations/kit-concerned.svg", assets + "card.svg"],
    ["override", "chrome://global/skin/illustrations/kit-happy.svg", assets + "card.svg"],
    ["override", "chrome://browser/skin/privatebrowsing/favicon.svg", assets + "private.png"],
  );
  registration = startup.registerChrome(Services.io.newURI(import.meta.url), overrides);

  Services.obs.addObserver(brandWindow, "browser-delayed-startup-finished");
  Services.obs.addObserver(win => {
    win.addEventListener("load", () => {
      if (win.document.documentURI === about) brandAbout(win);
    }, { once: true });
  }, "domwindowopened");
}

function brandWindow(win) {
  const doc = win.document;
  const menu = doc.getElementById("aboutName");
  if (menu) {
    menu.removeAttribute("data-l10n-id");
    menu.removeAttribute("appmenu-data-l10n-id");
    menu.setAttribute("label", "About Crust");
  }

  // Change only the browser's two title templates. Page titles and the
  // localized private browsing suffix are kept intact.
  const main = doc.getElementById("mainWindowTitle");
  const original = main?.textContent;
  // ESR 115 stores the localized templates on the root window instead.
  const root = doc.documentElement;
  const legacyBrand = root.getAttribute("data-title-default");
  if (!main && legacyBrand) {
    for (const key of ["data-title-default", "data-title-private",
      "data-content-title-default", "data-content-title-private"]) {
      const title = root.getAttribute(key);
      if (title) root.setAttribute(key, title.replace(legacyBrand, "Crust"));
    }
    win.gBrowser.updateTitlebar();
  }
  if (original && original !== "Crust") {
    for (const node of [main, doc.getElementById("privateWindowTitle")]) {
      if (!node?.textContent.includes(original)) continue;
      node.removeAttribute("data-l10n-id");
      node.textContent = node.textContent.replace(original, "Crust");
    }
    // ESR 153 caches the inputs and refreshes them on a locale change.
    win.gBrowser.observe(null, "intl:app-locales-changed");
  }

  if (Services.appinfo.OS === "WINNT" && !doc.documentElement.hasAttribute("taskbartab")) {
    setWindowsIcon(win).catch(error => console.warn("Crust window icon", error));
  }
}

async function setWindowsIcon(win) {
  const isPrivate = win.docShell.QueryInterface(Ci.nsILoadContext).usePrivateBrowsing;
  const uri = Services.io.newURI(assets + (isPrivate ? "private.png" : "icon256.png"));
  const channel = Services.io.newChannelFromURI(
    uri, null, Services.scriptSecurityManager.getSystemPrincipal(), null,
    Ci.nsILoadInfo.SEC_ALLOW_CROSS_ORIGIN_SEC_CONTEXT_IS_NULL, Ci.nsIContentPolicy.TYPE_IMAGE
  );
  const image = await ChromeUtils.fetchDecodedImage(uri, channel);
  if (win.closed) return;
  Cc["@mozilla.org/windows-ui-utils;1"].getService(Ci.nsIWindowsUIUtils)
    .setWindowIcon(win, image, image);
}

function brandAbout(win) {
  const doc = win.document;
  doc.documentElement.removeAttribute("data-l10n-id");
  doc.title = "About Crust";
  // Keep the native updater, runtime version, legal text and links together.
  const release = doc.getElementById("release");
  if (release) {
    release.textContent = `Crust ${version}`;
    release.hidden = false;
  }
  const runtime = doc.getElementById("distribution");
  if (runtime) {
    runtime.value = runtime.value ? `Runtime · ${runtime.value}` : "Firefox ESR runtime";
  }
  if (Services.appinfo.OS === "WINNT") {
    setWindowsIcon(win).catch(error => console.warn("Crust dialog icon", error));
  }
  const box = doc.getElementById("aboutDialogContainer");
  if (box && !win.matchMedia("(forced-colors: active)").matches) {
    box.style.backgroundColor = "#202023";
    box.style.color = "#faf9f7";
  }
}
