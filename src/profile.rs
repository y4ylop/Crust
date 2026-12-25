use crate::bundle::Bundle;
use crate::install::ADDONS;
use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};
use std::{fs, path::Path};

pub(crate) const UB: &str = "ublock0_raymondhill_net-browser-action";
pub(crate) const BW: &str = "_446900e4-71c2-419f-a6a7-df9c091e268b_-browser-action";

fn toolbar(selection: Bundle) -> Value {
    // ESR 153 customization schema. Seed it once so Firefox can migrate it.
    let mut state = json!({
        "placements": {
            "widget-overflow-fixed-list": [],
            "unified-extensions-area": [],
            "nav-bar": ["back-button","forward-button","stop-reload-button","vertical-spacer",
                "urlbar-container","downloads-button","reset-pbm-toolbar-button",UB,BW,"unified-extensions-button"],
            "toolbar-menubar": ["menubar-items"],
            "TabsToolbar": ["tabbrowser-tabs","new-tab-button","alltabs-button"],
            "vertical-tabs": [],
            "PersonalToolbar": ["personal-bookmarks"]
        },
        "seen": ["reset-pbm-toolbar-button",UB,BW,"developer-button","screenshot-button",
                 "firefox-view-button","fxa-toolbar-menu-button"],
        "dirtyAreaCache": ["unified-extensions-area","nav-bar","TabsToolbar","vertical-tabs"],
        "currentVersion": 24, "newElementCount": 0
    });
    for (key, enabled) in [(UB, selection.ublock()), (BW, selection.bitwarden())] {
        if !enabled {
            state["placements"]["nav-bar"]
                .as_array_mut()
                .unwrap()
                .retain(|item| item != key);
            state["seen"]
                .as_array_mut()
                .unwrap()
                .retain(|item| item != key);
        }
    }
    state
}

fn prefs(selection: Bundle) -> String {
    let settings = json!({
        "toolkit.legacyUserProfileCustomizations.stylesheets":true,
        "browser.uiCustomization.state":toolbar(selection).to_string(),
        "browser.compactmode.show":true,
        "browser.uidensity":1,
        "browser.tabs.inTitlebar":1,
        "browser.toolbars.bookmarks.visibility":"never",
        "browser.startup.homepage":"about:home",
        "browser.startup.page":1,
        "crust.welcome.pending":true,
        "browser.startup.homepage_override.mstone":"ignore",
        "browser.aboutwelcome.enabled":false,
        "browser.shell.checkDefaultBrowser":false,
        "browser.newtabpage.enabled":true,
        "browser.newtabpage.activity-stream.feeds.topsites":false,
        "browser.newtabpage.activity-stream.feeds.section.highlights":false,
        "browser.newtabpage.activity-stream.feeds.section.topstories":false,
        "browser.newtabpage.activity-stream.showSponsored":false,
        "browser.newtabpage.activity-stream.showSponsoredTopSites":false,
        "browser.newtabpage.activity-stream.showSearch":false,
        "browser.newtabpage.activity-stream.showWeather":false,
        "browser.urlbar.suggest.quicksuggest.sponsored":false,
        "browser.urlbar.suggest.quicksuggest.nonsponsored":false,
        "browser.search.suggest.enabled":false,
        "browser.discovery.enabled":false,
        "browser.messaging-system.whatsNewPanel.enabled":false,
        "browser.tabs.closeWindowWithLastTab":false,
        "sidebar.visibility":"hide-sidebar",
        "signon.rememberSignons": !selection.bitwarden(),
        "signon.autofillForms": !selection.bitwarden(),
        "datareporting.healthreport.uploadEnabled":false,
        "toolkit.telemetry.enabled":false
    });
    let mut text = String::from("// Mozilla User Preferences\n\n");
    for (name, value) in settings.as_object().unwrap() {
        text.push_str(&format!("user_pref({name:?}, {value});\n"));
    }
    text
}

pub fn names(parent: &Path) -> Result<Vec<String>> {
    let mut names = vec![String::from("personal"), String::from("work")];
    if parent.is_dir() {
        for entry in fs::read_dir(parent)? {
            let entry = entry?;
            if entry.file_type()?.is_dir()
                && entry.path().join(".crust-profile").is_file()
                && let Some(raw) = entry.file_name().to_str()
                && let Ok(name) = crate::profile_name(raw)
                && name == raw
                && !names.contains(&name)
            {
                names.push(name);
            }
        }
    }
    names[2..].sort();
    Ok(names)
}

pub fn create(path: &Path, selection: Bundle) -> Result<()> {
    if path.is_dir() {
        ensure!(
            path.join(".crust-profile").is_file(),
            "This folder already exists and has no Crust profile marker. Choose a different profile."
        );
        return Ok(());
    }
    let parent = path.parent().context("No profile directory")?;
    fs::create_dir_all(parent)?;
    let staging = tempfile::Builder::new().prefix("new-").tempdir_in(parent)?;
    let chrome = staging.path().join("chrome");
    fs::create_dir(&chrome)?;
    fs::write(
        chrome.join("userChrome.css"),
        include_str!("../ui/userChrome.css"),
    )?;
    fs::write(
        chrome.join("userContent.css"),
        include_str!("../ui/userContent.css"),
    )?;
    fs::write(chrome.join("crust.svg"), include_str!("../ui/crust.svg"))?;
    fs::write(staging.path().join("prefs.js"), prefs(selection))?;
    selection.write(staging.path())?;
    fs::write(
        staging.path().join(".crust-profile"),
        env!("CARGO_PKG_VERSION"),
    )?;
    fs::rename(staging.path(), path)?;
    Ok(())
}

pub fn status(path: &Path) -> Result<(String, bool)> {
    let bytes = fs::read(path.join("extensions.json"))
        .context("No saved extension status yet. Open this profile, wait for initialization, then close it and check again.")?;
    let state: Value = serde_json::from_slice(&bytes)?;
    let list = state["addons"]
        .as_array()
        .context("Unrecognized Firefox extension registry")?;
    let mut report = String::new();
    let mut ready = true;
    let selection = Bundle::read(path)?;
    for (addon, expected) in ADDONS
        .iter()
        .zip([selection.ublock(), selection.bitwarden()])
    {
        let name = addon.package.name;
        let entry = list
            .iter()
            .find(|x| x["id"] == addon.id && x["location"] == "app-profile");
        let line = match entry {
            Some(x) => {
                let active =
                    x["active"] == true && x["userDisabled"] == false && x["appDisabled"] == false;
                let signed = x["signedState"].as_i64().is_some_and(|n| n >= 2);
                ready &= active && signed;
                format!(
                    "{}   ·   {}   ·   {}",
                    x["version"].as_str().unwrap_or("?"),
                    if active { "active" } else { "inactive" },
                    if signed {
                        "signed"
                    } else {
                        "signature unconfirmed"
                    }
                )
            }
            None if !expected => "not selected at setup".into(),
            None => {
                ready = false;
                "missing".into()
            }
        };
        report.push_str(&format!("{name}   {line}\n"));
    }
    Ok((report, ready))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profile_creation_preserves_preferences() -> Result<()> {
        let parent = tempfile::tempdir()?;
        let path = parent.path().join("personal");
        create(&path, Bundle::Both)?;
        let file = path.join("prefs.js");
        let initial = fs::read_to_string(&file)?;
        assert!(initial.contains(BW) && initial.contains(UB));
        assert!(!initial.contains("xpinstall.signatures"));
        fs::write(&file, "custom value")?;
        create(&path, Bundle::Both)?;
        assert_eq!(fs::read_to_string(&file)?, "custom value");
        Ok(())
    }
    #[test]
    fn choices_apply_to_new_profiles_only() -> Result<()> {
        let temp = tempfile::tempdir()?;
        let p = temp.path().join("campus");
        fs::create_dir(temp.path().join("other"))?;
        create(&p, Bundle::Ublock)?;
        create(&p, Bundle::Both)?;
        let text = fs::read_to_string(p.join("prefs.js"))?;
        assert!(text.contains(UB) && !text.contains(BW));
        assert!(text.contains(r#""signon.rememberSignons", true"#));
        assert_eq!(names(temp.path())?, ["personal", "work", "campus"]);
        assert!(!prefs(Bundle::None).contains(UB));
        assert!(prefs(Bundle::Bitwarden).contains(BW));
        fs::write(
            p.join("extensions.json"),
            json!({"addons":[{
                "id":ADDONS[0].id, "location":"app-profile", "active":true,
                "userDisabled":false,"appDisabled":false,"signedState":2
            }]})
            .to_string(),
        )?;
        let (report, ready) = status(&p)?;
        assert!(ready && report.contains("not selected"));
        Ok(())
    }

    #[test]
    fn refuses_foreign_profile() {
        let unmarked = tempfile::tempdir().unwrap();
        assert!(create(unmarked.path(), Bundle::Both).is_err());
    }
    #[test]
    fn requires_two_active_signed_addons() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let save = |items: &[Value]| {
            fs::write(
                dir.path().join("extensions.json"),
                json!({"addons":items}).to_string(),
            )
        };
        let mut entries = ADDONS.map(|a| {
            json!({"id":a.id,"location":"app-profile","active":true,
            "signedState":2,"appDisabled":false,"userDisabled":false})
        });
        save(&entries[..1])?;
        assert!(!status(dir.path())?.1);
        save(&entries)?;
        assert!(status(dir.path())?.1);
        entries[0]["signedState"] = json!(0);
        save(&entries)?;
        assert!(!status(dir.path())?.1);
        entries[0]["signedState"] = json!(2);
        entries[1]["userDisabled"] = json!(true);
        save(&entries)?;
        assert!(!status(dir.path())?.1);
        Ok(())
    }
}
