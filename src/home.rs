//! Install the local home UI in Crust's private ESR tree. No files are sourced
//! from a profile except its data. Register the entry point last.
use anyhow::{Context, Result};
use sha2::{Digest, Sha256};
use std::{fs, io::Write, path::Path};

const LOADER: &str = "pref(\"general.config.filename\", \"crust.cfg\");\npref(\"general.config.obscure_value\", 0);\n";
const OLD_CHROME: &str = "e826fed6480a1df1a38d06c92d39ad5cd69bc51096c0d00573154e7752b78ed8";

fn replace(path: &Path, bytes: &[u8]) -> Result<()> {
    if fs::read(path).is_ok_and(|current| current == bytes) {
        return Ok(());
    }
    let dir = path.parent().context("Missing asset directory")?;
    fs::create_dir_all(dir)?;
    let mut temp = tempfile::NamedTempFile::new_in(dir)?;
    temp.write_all(bytes)?;
    temp.persist(path)?;
    Ok(())
}

pub fn install(runtime: &Path, profile: &Path) -> Result<()> {
    let home = runtime.join("crust-home");
    let assets = format!(
        "export const html = {};\nexport const css = {};\nexport const logo = {};\nexport const surface = {};\nexport const desktop = {};\nexport const version = {};\n",
        serde_json::to_string(include_str!("../ui/home/home.html"))?,
        serde_json::to_string(include_str!("../ui/home/home.css"))?,
        serde_json::to_string(include_str!("../ui/crust.svg"))?,
        serde_json::to_string(include_str!("../ui/home/surface.css"))?,
        serde_json::to_string(include_str!("../ui/home/desktop.css"))?,
        serde_json::to_string(env!("CARGO_PKG_VERSION"))?,
    );
    replace(&home.join("Assets.sys.mjs"), assets.as_bytes())?;
    for (name, data) in [
        (
            "CrustHomeParent.sys.mjs",
            include_str!("../ui/home/CrustHomeParent.sys.mjs"),
        ),
        (
            "CrustHomeChild.sys.mjs",
            include_str!("../ui/home/CrustHomeChild.sys.mjs"),
        ),
        (
            "Desktop.sys.mjs",
            include_str!("../ui/home/Desktop.sys.mjs"),
        ),
        ("commands.mjs", include_str!("../ui/home/commands.mjs")),
        ("updates.mjs", include_str!("../ui/home/updates.mjs")),
        ("model.mjs", include_str!("../ui/home/model.mjs")),
    ] {
        replace(&home.join(name), data.as_bytes())?;
    }
    replace(
        &runtime.join("crust.cfg"),
        include_bytes!("../ui/home/crust.cfg"),
    )?;
    replace(&runtime.join("defaults/pref/crust.js"), LOADER.as_bytes())?;

    // Only upgrade the exact 0.1.0 theme. Never overwrite user CSS or prefs.js.
    let chrome = profile.join("chrome/userChrome.css");
    if let Ok(previous) = fs::read(&chrome)
        && format!("{:x}", Sha256::digest(previous)) == OLD_CHROME
    {
        replace(&chrome, include_bytes!("../ui/userChrome.css"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installs_repairs_and_preserves_edits() -> Result<()> {
        let temp = tempfile::tempdir()?;
        let runtime = temp.path().join("runtime");
        let profile = temp.path().join("profile");
        crate::profile::create(&profile, crate::bundle::Bundle::Both)?;
        let chrome = profile.join("chrome/userChrome.css");
        let loader = runtime.join("defaults/pref/crust.js");
        let assets = runtime.join("crust-home/Assets.sys.mjs");
        let settings = profile.join("crust-home.json");
        install(&runtime, &profile)?;
        assert!(!fs::read_to_string(&loader)?.contains("sandbox"));
        let desktop = runtime.join("crust-home/Desktop.sys.mjs");
        fs::write(&desktop, "stale version")?;
        fs::write(&chrome, "/* custom */")?;
        fs::write(&settings, "{}")?;
        fs::remove_file(&assets)?;
        install(&runtime, &profile)?;
        assert!(fs::read_to_string(assets)?.contains("Customize"));
        assert!(fs::read_to_string(desktop)?.contains("openPanel"));
        assert_eq!(fs::read_to_string(chrome)?, "/* custom */");
        assert_eq!(fs::read_to_string(settings)?, "{}");
        Ok(())
    }
}
