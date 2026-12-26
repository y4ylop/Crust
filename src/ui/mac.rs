//! Finder dialogs use only fixed AppleScript. User data goes through argv.
use crate::bundle::Bundle;
use anyhow::{Context, Result, ensure};
use std::{io::IsTerminal, path::Path, process::Command};

pub fn shift_down() -> bool {
    false
}

fn dialog(source: &str, args: &[&str]) -> Result<Option<String>> {
    let out = Command::new("/usr/bin/osascript")
        .args(["-e", source])
        .args(args)
        .output()
        .context("Could not start the macOS dialog")?;
    ensure!(
        out.status.success(),
        "Could not show the Crust dialog. Run the launcher in Terminal with --help."
    );
    let value = String::from_utf8(out.stdout)?.trim().to_owned();
    Ok((!value.is_empty()).then_some(value))
}

pub fn welcome() -> Result<Option<Bundle>> {
    let message = if crate::macos::current()? == crate::macos::Track::HighSierra {
        "This Mac needs Firefox ESR 115 and older extensions. macOS 10.13 and 10.14 are no longer maintained. Avoid sensitive browsing. Choose extensions to download with the browser (about 170 MB total)."
    } else {
        "Choose extensions for this installation. Crust downloads Firefox ESR and the selected extensions from Mozilla (about 190 MB total)."
    };
    let value = dialog(
        r#"on run argv
        set picked to choose from list {"uBlock Origin", "Bitwarden"} with title "Welcome to Crust" with prompt (item 1 of argv) default items {"uBlock Origin", "Bitwarden"} OK button name "Install" with multiple selections allowed and empty selection allowed
        if picked is false then return ""
        if (count of picked) = 2 then return "both"
        if picked contains "uBlock Origin" then return "ublock"
        if picked contains "Bitwarden" then return "bitwarden"
        return "none"
    end run"#,
        &[message],
    )?;
    value.as_deref().map(Bundle::parse).transpose()
}

pub fn choose(names: &[String]) -> Result<Option<Vec<String>>> {
    let choices: Vec<_> = names.iter().map(String::as_str).collect();
    let Some(picked) = dialog(
        r#"on run argv
        set entries to argv & {"New profile…", "Private window", "Check extensions"}
        set picked to choose from list entries with title "Crust" with prompt "Choose a profile" default items {"personal"}
        if picked is false then return ""
        if item 1 of picked is "New profile…" then
            try
                return text returned of (display dialog "Profile name" default answer "" with title "Crust")
            on error number -128
                return ""
            end try
        end if
        return item 1 of picked
    end run"#,
        &choices,
    )?
    else {
        return Ok(None);
    };
    Ok(Some(match picked.as_str() {
        "Private window" => vec!["--private".into()],
        "Check extensions" => vec!["--check".into()],
        _ => vec!["--profile".into(), crate::profile_name(&picked)?],
    }))
}

#[derive(Default)]
pub struct Progress {
    terminal: bool,
}

impl Progress {
    pub fn update(&self, pct: u32, message: String) -> Result<()> {
        if self.terminal {
            eprint!("\r{pct:3}%  {message:64}");
        }
        Ok(())
    }
}

pub fn setup(root: &Path, selection: Bundle) -> Result<bool> {
    if !std::io::stderr().is_terminal() {
        let _ = dialog(
            r#"display notification "Downloading and verifying Firefox. Crust will open when setup finishes." with title "Setting up Crust""#,
            &[],
        );
    }
    let progress = Progress {
        terminal: std::io::stderr().is_terminal(),
    };
    crate::install::install(root, &progress, selection)?;
    eprintln!();
    Ok(true)
}

pub fn show(message: &str, error: bool) {
    if !std::io::stderr().is_terminal()
        && dialog(
            r#"on run argv
        display dialog (item 1 of argv) with title "Crust" buttons {"OK"} default button "OK"
    end run"#,
            &[message],
        )
        .is_ok()
    {
        return;
    }
    if error {
        eprintln!("{message}");
    } else {
        println!("{message}");
    }
}
