// One queue for the browser process, shared by every workspace. The existing
// Sleeping tabs timer calls check(). A quiet browser alone never rearms it.
const quiet = 45000;
const startupDelay = 18000;
const cooldown = 10 * 60000;
const batch = 4;

export class IdleCleanup {
  constructor({ now, dispatch, enabled, safe, release }) {
    this.now = now;
    this.dispatch = dispatch;
    this.enabled = enabled;
    this.safe = safe;
    this.release = release;
    this.lastInput = now();
    this.lastRun = -Infinity;
    this.startupScheduled = false;
    this.closed = batch; // One pass after startup.
    this.queued = false;
    this.running = null;
  }

  activity() {
    this.lastInput = this.now();
  }

  retired(count = 1) {
    this.closed = Math.min(this.closed + count, batch);
  }

  // Give an untouched launch one earlier chance. Never reschedule on
  // activity or workspace changes. The minute timer covers missed chances.
  startup(schedule) {
    if (this.startupScheduled || !this.enabled() || this.lastRun !== -Infinity) return;
    this.startupScheduled = true;
    schedule(() => this.check(startupDelay), startupDelay);
  }

  due(grace) {
    const time = this.now();
    return !this.running && this.closed >= batch && time - this.lastInput >= grace &&
      time - this.lastRun >= cooldown && this.enabled();
  }

  check(grace = quiet) {
    if (this.queued || !this.due(grace)) return;
    this.queued = true;
    try {
      this.dispatch(() => {
        this.queued = false;
        // A new interaction, window, call or preference change can arrive
        // between the timer tick and the browser's next idle opportunity.
        if (this.due(grace) && this.safe()) this.run();
      });
    } catch {
      this.queued = false;
    }
  }

  // Manual requests share a pass already in progress. They work even with
  // automatic cleanup disabled and satisfy any outstanding startup request.
  run() {
    if (this.running) return this.running;
    this.lastRun = this.now();
    this.closed = 0;
    this.running = new Promise(resolve => {
      try {
        this.release(() => resolve(true));
      } catch {
        resolve(false);
      }
    }).finally(() => { this.running = null; });
    return this.running;
  }
}

// The native memory service acts across all windows. Skip the whole pass
// when any tab is busy or when we cannot inspect a window reliably.
export function busyWindow(win) {
  if (win.closed || !win.gBrowser || win.document.fullscreenElement ||
      win.windowUtils.isHandlingUserInput || win.document.querySelector("#crust-commands[open]")) return true;
  for (const tab of win.gBrowser.tabs) {
    if (tab.closing || tab.hasAttribute("pending")) continue;
    const browser = tab.linkedBrowser;
    const context = browser?.browsingContext;
    const page = context?.currentWindowGlobal;
    if (!page || tab.hasAttribute("busy") || tab.hasAttribute("devtools") ||
        context.watchedByDevTools || browser.hasAttribute("tabmodalPromptShowing") ||
        tab.soundPlaying || tab.pictureinpicture || tab.hasAttribute("soundplaying") ||
        context.mediaController?.isPlaying || tab.hasAttribute("sharing") ||
        win.webrtcUI.browserHasStreams(browser) || page.hasActivePeerConnections()) return true;
  }
  return false;
}
