# Crust roadmap

[0.8.0](https://github.com/y4ylop/Crust/releases/tag/v0.8.0) is the current desktop preview. Work has started on 0.9.0. The Android and iPhone builds are planned. Version numbers below describe the proposed order of work. Each platform can keep its last working version while another platform gets a preview.

Crust should stay small enough for a laptop with limited RAM. A user who only wants a browser should be able to open it, block ads and browse without creating a Crust account or running a sync service.

## Release plan

| Version | Main goal | Proposed additions |
| --- | --- | --- |
| [0.9.0](#090-desktop-memory) | Reduce startup RAM and measure extension overhead | Track startup time and memory regressions on every release |
| [0.10.0](#0100-android-apk) | Ship a lightweight Android APK | Bring desktop pins to the phone and make site exceptions easy |
| [0.11.0](#0110-ios-ipa-and-iphone-duo) | Ship an iOS IPA and support iPhone Duo | Compare two pages when unfolded |
| [0.12.0](#0120-send-a-page) | Move one page between phone and computer | QR sharing without a Crust account |
| [0.13.0](#0130-pair-devices) | Pair trusted devices and send tabs both ways | A local inbox with expiring links |
| [0.14.0](#0140-selective-sync) | Keep bookmarks, pins and folders in sync | Offline edits, undo and lost-device removal |
| [0.15.0](#0150-portable-workspaces) | Continue a browsing session on another device | Save a whole workspace and reopen pages on demand |
| [0.16.0](#0160-battery-and-privacy) | Reduce background work on phones and laptops | Battery saver, clean link sharing and per-site controls |
| [0.17.0](#0170-updates-and-recovery) | Make upgrades and recovery reliable | Verified updates, profile backups and restore previews |
| [1.0.0](#100-stable-release) | Release a dependable daily browser | Publish performance, compatibility and recovery results |

## 0.9.0 Desktop memory

- [ ] Compare 0.9.0 with 0.8.0 and Firefox on Home, one page and a restored session. Record memory for the full process tree at 10, 30 and 120 seconds. Measure time until the address bar and first page respond.
- [ ] Try one earlier cleanup on an untouched launch. Defer it on input, loading, calls or playback. Keep the existing private-window, unsaved-form and tab-sleep protections.
- [ ] Compare uBlock Origin alone, Bitwarden alone, both and neither on disposable profiles. Measure the shared extension process separately from total RAM. Look for avoidable work in Crust before changing browser or extension behavior.
- [ ] Keep both extensions enabled by default. Check blocking on the first page and password autofill with a test account. Preserve existing user choices and site isolation.

**Proposed target** — Save at least 10% of whole-browser RAM at 30 seconds on both Home and one page versus 0.8.0, with no more than a 5% slowdown in median time to first interaction. Repeat the runs and publish the spread. Report the extension result separately even if it stays flat. Confirm on a Fedora desktop and Windows 11 before generalizing the [Linux benchmarks](memory.md).

## 0.10.0 Android APK

- [ ] Build a small Android WebView app with Crust Home, a thumb-friendly address bar, search, tabs, bookmarks, pins, private browsing and the system share sheet.
- [ ] Block known ad and tracking domains on device. Include a site exception switch and a way to report broken pages. Test both allowed and blocked requests. Publish the rule coverage and limitations.
- [ ] Test Android Autofill with the separate Bitwarden app. Check that a login is offered only for the intended site. Test fresh install, upgrade and being reopened after Android reclaims memory.
- [ ] Offer a preview of Home pins imported from a desktop backup. Read only validated web links and folder names. Ignore wallpaper files, CSS and other desktop-only fields.

**Ready to test when** a signed APK installs and upgrades on a real Android phone, retains bookmarks and opens links from another app. Record APK size, cold start and RAM with one and ten tabs on a lower-memory phone. Keep the signing key outside the repository.

## 0.11.0 iOS IPA and iPhone Duo

- [ ] Build the same essentials with WKWebView, native WebKit blocking rules from the shared list and the iOS share sheet. Test Password AutoFill with Bitwarden installed separately.
- [ ] On the outer display, keep navigation within reach. On the inner display, make room for a tab sidebar. On partial folds, keep controls clear of the fold and camera.
- [ ] Preserve the current web view, history, scroll position, draft text and active tab through folding, unfolding, rotation and resizing.
- [ ] Try an optional two-page comparison view. On closing the phone, keep the last focused page in front and leave the other tab available.

**Ready to test when** a provisioned IPA installs on registered iPhones, including an iPhone Duo, and passes the transition tests on hardware. Use TestFlight for a wider beta once enrollment and signing are in place. Track simulator and device results separately.

[Apple’s iPhone Duo layout guide](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo) · [Testing an IPA on registered devices](https://developer.apple.com/documentation/xcode/distributing-your-app-to-your-development-devices) · [TestFlight](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases)

## 0.12.0 Send a page

- [ ] On a computer, choose **Send to phone** to show a QR code for the current web address. Let the phone use its existing camera. Offer the same QR action on mobile and a copy-link fallback.
- [ ] Show the destination before sharing. Reject local files, browser settings, executable schemes and addresses with embedded credentials. Keep private tabs out of sharing.
- [ ] Explain that anyone who sees a link QR code can read it. Warn about links containing sensitive query parameters. Avoid automatic clipboard access.

**Ready to test when** a user can move a page from Fedora to either phone without an account, a dedicated server or any background process. The QR code carries only the link the user chose.

## 0.13.0 Pair devices

- [ ] Pair a phone with a selected desktop profile using a short-lived QR invitation. Confirm the device names and a matching code on both screens.
- [ ] Start with devices on the same network. Use an established authenticated, encrypted transport. Keep discovery off until the user starts pairing.
- [ ] Send a regular tab in either direction. Preview the destination in an inbox before opening it. Expire unread links and let users remove a lost phone.

**Ready to test when** a phone can send a page to a Windows, Fedora or Mac profile and receive one back. A second profile, expired invitation or revoked device must fail to receive new links. Test that an idle, unpaired browser does no discovery work.

## 0.14.0 Selective sync

- [ ] Let users opt into bookmarks, Home pins and folders independently. Start with paired devices that can connect directly. Handle edits offline and reconnect without duplicates.
- [ ] Preserve both copies of a conflicting edit, support undo after deletion and show the last successful sync per device. Test coexistence with Firefox Sync before enabling bookmark sync in a profile already using it.
- [ ] Exclude private tabs, passwords, cookies, form contents, extension data and browsing history. Use an established end-to-end encrypted sync design and review recovery and revocation before wider testing.

**Ready to test when** two phones and a computer can independently edit the same folder offline, reconnect in different orders and agree on the result without silently losing an edit. Removing a device stops future access. Explain which local copies remain.

## 0.15.0 Portable workspaces

- [ ] **Save for later** stores the names, order and links of a workspace locally. Preview the saved list before closing anything. Keep unsaved work open.
- [ ] Send a selected workspace to a paired device. Offer **Open one** and **Open all**. Load pages as selected so a long reading list can stay light.
- [ ] Offer an optional reading position for articles. Fall back to the page URL if the document changed. Leave sessions, account access and drafts on the original device.

**Ready to test when** a user can save 30 laptop tabs, pick one on a phone and return to the laptop without the phone loading the other 29 pages.

## 0.16.0 Battery and privacy

- [ ] Offer battery saver with fewer background checks and deferred sync. Respect calls, music, active downloads and sites marked **Keep awake**.
- [ ] Let users clear data for one site and see why a page was blocked. Keep any protection counts local.
- [ ] Offer **Copy clean link** with a preview of removed tracking parameters and a way to copy the original. Leave signed and login links untouched.

**Ready to test when** a repeatable idle and browsing test shows lower background CPU or energy use without interrupting a call, playback, a download or a draft.

## 0.17.0 Updates and recovery

- [ ] Separate stable and preview channels. Verify release metadata and package signatures before installing. Keep manual updates available and respect each platform’s distribution rules.
- [ ] Add a profile backup and restore preview for bookmarks, pins, folders and workspace links. Show exactly what will be replaced. Test recovery from an interrupted update.
- [ ] Document runtime security updates, the minimum supported OS versions and what happens when an older Firefox ESR stops receiving fixes. Review High Sierra support separately.

**Ready to test when** a modified package is rejected, an interrupted update leaves a working browser and a backup can be restored into a clean profile without overwriting the original.

## 1.0.0 Stable release

- [ ] Publish a test matrix with real-device results for Windows, Fedora, supported Macs, Android, iPhone and iPhone Duo. Mark unsupported or preview-only combinations clearly.
- [ ] Publish comparable RAM, responsiveness and battery measurements, including regressions. Keep benchmarks reproducible and distinguish desktop extensions from mobile blocking.
- [ ] Verify keyboard navigation, screen readers, large text, right-to-left layouts, downloads, login flows, video calls and crash recovery. Resolve known data-loss and privacy issues before promoting a platform to stable.
- [ ] Provide migration, uninstall, backup, recovery, privacy and security-reporting instructions. Confirm a fresh install works without pairing or sync.

## Decisions before implementation

The additional features above are proposals. The release order keeps three decisions separate.

1. **Mobile distribution.** Choose the Android signing owner and iOS developer team before distributing builds that users expect to upgrade.
2. **Remote sync.** Decide whether off-network access is worth operating a relay after direct pairing works. The first transfers require no hosted Crust account.
3. **Resource tradeoffs.** Keep optional features off the startup path. If a feature increases idle memory or battery use, publish the cost and decide whether to keep it optional or postpone it.
