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

fn install_branding(runtime: &Path) -> Result<()> {
    let dir = runtime.join("crust-home/branding");
    replace(&dir.join("crust.svg"), include_bytes!("../ui/crust.svg"))?;
    // The Settings card crops illustrations to 5:4. Leave space on each
    // edge so it can show the entire square tile.
    let card = include_str!("../ui/crust.svg").replace("0 0 128 128", "-56 -32 240 192");
    replace(&dir.join("card.svg"), card.as_bytes())?;
    replace(
        &dir.join("wordmark.svg"),
        include_bytes!("../ui/branding/wordmark.svg"),
    )?;
    replace(
        &dir.join("private.png"),
        include_bytes!("../ui/branding/private.png"),
    )?;
    replace(
        &dir.join("brand.properties"),
        b"brandShorterName=Crust\nbrandShortName=Crust\nbrandFullName=Crust\n",
    )?;

    for (size, bytes) in [
        (16, &include_bytes!("../ui/branding/icon16.png")[..]),
        (32, include_bytes!("../ui/branding/icon32.png")),
        (48, include_bytes!("../ui/branding/icon48.png")),
        (64, include_bytes!("../ui/branding/icon64.png")),
        (128, include_bytes!("../ui/branding/icon128.png")),
        (256, include_bytes!("../ui/branding/icon256.png")),
    ] {
        replace(&dir.join(format!("icon{size}.png")), bytes)?;
        // GTK falls back to these loose PNGs if no theme icon is available.
        #[cfg(target_os = "linux")]
        replace(
            &runtime.join(format!("browser/chrome/icons/default/default{size}.png")),
            bytes,
        )?;
    }
    Ok(())
}

pub fn install(runtime: &Path, profile: &Path) -> Result<()> {
    let home = runtime.join("crust-home");
    install_branding(runtime)?;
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
            "Branding.sys.mjs",
            include_str!("../ui/home/Branding.sys.mjs"),
        ),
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
        ("styles/home.css", include_str!("../ui/home/home.css")),
        ("styles/surface.css", include_str!("../ui/home/surface.css")),
        ("commands.mjs", include_str!("../ui/home/commands.mjs")),
        ("idle.mjs", include_str!("../ui/home/idle.mjs")),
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
    fn restores_icons_after_a_runtime_refresh_without_patching_binaries() -> Result<()> {
        let temp = tempfile::tempdir()?;
        let runtime = temp.path();
        let exe = runtime.join(crate::install::EXE);
        fs::create_dir_all(exe.parent().unwrap())?;
        let archive = runtime.join("omni.ja");
        fs::write(&exe, b"original executable")?;
        fs::write(&archive, b"original archive")?;
        install_branding(runtime)?;
        let dir = runtime.join("crust-home/branding");
        fs::remove_file(dir.join("icon32.png"))?;
        fs::write(dir.join("private.png"), b"stale")?;
        #[cfg(target_os = "linux")]
        fs::write(
            runtime.join("browser/chrome/icons/default/default48.png"),
            b"upstream",
        )?;
        install_branding(runtime)?;
        for size in [16_u32, 32, 48, 64, 128, 256] {
            let icon = fs::read(dir.join(format!("icon{size}.png")))?;
            assert!(icon.starts_with(b"\x89PNG\r\n\x1a\n"));
            assert_eq!(icon[16..20], size.to_be_bytes());
            assert_eq!(icon[20..24], size.to_be_bytes());
            #[cfg(target_os = "linux")]
            assert_eq!(
                icon,
                fs::read(runtime.join(format!("browser/chrome/icons/default/default{size}.png")))?
            );
        }
        assert_eq!(
            fs::read(dir.join("private.png"))?,
            include_bytes!("../ui/branding/private.png")
        );
        assert_eq!(fs::read(exe)?, b"original executable");
        assert_eq!(fs::read(archive)?, b"original archive");
        Ok(())
    }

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
