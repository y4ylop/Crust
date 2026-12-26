//! A real first launch with no existing profile and no user credentials.
//! Explicit opt-in because it downloads the actual browser and extensions.
use anyhow::{Context, Result, ensure};
use std::{
    fs,
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

#[test]
#[ignore = "fetches Firefox ESR and both XPIs from Mozilla"]
fn fresh_profile_renders_and_has_both_extensions() -> Result<()> {
    let temp = tempfile::Builder::new().prefix("Crust test ").tempdir()?;
    let data = temp.path();
    let progress = crate::ui::Progress::default();
    crate::install::install(data, &progress, crate::bundle::Bundle::Both)?;
    let profile = data.join("test-profile");
    crate::profile::create(&profile, crate::bundle::Bundle::Both)?;
    crate::home::install(&crate::install::resources(&data.join("runtime")), &profile)?;
    let html = data.join("sample.html");
    fs::write(
        &html,
        "<!doctype html><title>Crust</title><h1>Local rendering test</h1>",
    )?;
    let png = data.join("page.png");
    // Firefox's headless capture expects a URI. Temp paths can include spaces.
    let filename = html
        .to_string_lossy()
        .replace('\\', "/")
        .replace('%', "%25")
        .replace(' ', "%20")
        .replace('#', "%23")
        .replace('?', "%3F");
    let file_url = format!("file:///{}", filename.trim_start_matches('/'));
    let mut browser = Command::new(data.join("runtime").join(crate::install::EXE));
    #[cfg(windows)]
    browser.arg("--wait-for-browser");
    let mut child = browser
        .arg("--headless")
        .arg("--profile")
        .arg(&profile)
        .arg("--screenshot")
        .arg(&png)
        .arg(file_url)
        .stdin(Stdio::null())
        .spawn()?;
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait()? {
            ensure!(status.success(), "Firefox returned {status}");
            break;
        }
        if start.elapsed() > Duration::from_secs(90) {
            let _ = child.kill();
            let _ = child.wait();
            anyhow::bail!("Firefox took longer than 90 seconds");
        }
        thread::sleep(Duration::from_millis(300));
    }
    ensure!(
        fs::read(png)?.starts_with(b"\x89PNG\r\n\x1a\n"),
        "No screenshot"
    );
    let (report, ok) = crate::profile::status(&profile)?;
    println!("{report}");
    ensure!(ok, "One or more extensions did not start");
    let prefs = fs::read_to_string(profile.join("prefs.js"))?;
    let toolbar = prefs
        .lines()
        .find_map(|line| {
            line.strip_prefix("user_pref(\"browser.uiCustomization.state\", ")
                .and_then(|s| s.strip_suffix(");"))
        })
        .context("No toolbar state")?;
    let state: serde_json::Value = serde_json::from_str(&serde_json::from_str::<String>(toolbar)?)?;
    let nav = state["placements"]["nav-bar"]
        .as_array()
        .context("No nav bar")?;
    for button in [crate::profile::UB, crate::profile::BW] {
        ensure!(
            nav.iter().any(|v| v == button),
            "{button} is missing from toolbar"
        );
    }
    Ok(())
}
