//! Select one runtime family per Mac. Never ask an older Gecko to open a
//! profile which may have already been migrated by the current release.
use anyhow::{Context, Result, bail, ensure};
#[cfg(target_os = "macos")]
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Track {
    HighSierra,
    Current,
}

pub fn track(product_version: &str) -> Result<Track> {
    let mut parts = product_version.trim().split('.');
    let mut number = || {
        parts
            .next()
            .and_then(|v| v.parse::<u32>().ok())
            .context("Could not determine the macOS version")
    };
    let major = number()?;
    let minor = number()?;
    ensure!(
        parts.all(|v| v.parse::<u32>().is_ok()),
        "Unexpected macOS version"
    );
    match (major, minor) {
        (10, 13..=14) => Ok(Track::HighSierra),
        (10, 15..) | (11.., _) => Ok(Track::Current),
        _ => bail!("Crust requires macOS High Sierra 10.13 or later."),
    }
}

#[cfg(target_os = "macos")]
pub fn current() -> Result<Track> {
    let result = Command::new("/usr/bin/sw_vers")
        .arg("-productVersion")
        .output()?;
    ensure!(result.status.success(), "Cannot read the macOS version");
    track(std::str::from_utf8(&result.stdout)?)
}

#[cfg(target_os = "macos")]
pub fn root() -> Result<PathBuf> {
    let base = PathBuf::from(std::env::var_os("HOME").context("HOME missing")?)
        .join("Library/Application Support/Crust");
    Ok(base.join(match current()? {
        Track::HighSierra => "Legacy",
        Track::Current => "Current",
    }))
}

#[cfg(target_os = "macos")]
pub fn extract(dmg: &Path, stage: &Path) -> Result<PathBuf> {
    // The caller already verified the complete DMG against Mozilla's digest.
    // Mount at a fresh, private path instead of relying on a /Volumes name.
    let mount = stage.join("mounted");
    fs::create_dir(&mount)?;
    let core = stage.join("runtime");
    let app = core.join("Firefox.app");
    fs::create_dir(&core)?;
    let attached = Command::new("/usr/bin/hdiutil")
        .args(["attach", "-readonly", "-nobrowse", "-quiet", "-mountpoint"])
        .arg(&mount)
        .arg(dmg)
        .status()?;
    ensure!(
        attached.success(),
        "macOS could not mount the verified Firefox image"
    );
    let copied = Command::new("/usr/bin/ditto")
        .arg(mount.join("Firefox.app"))
        .arg(&app)
        .status();
    // Try to detach even when ditto failed to start or the disk is full.
    let detached = Command::new("/usr/bin/hdiutil")
        .args(["detach", "-quiet"])
        .arg(&mount)
        .status()?;
    ensure!(
        detached.success(),
        "Could not eject the Firefox disk image at {}",
        mount.display()
    );
    ensure!(
        copied?.success(),
        "Could not copy Firefox from the mounted image"
    );
    // Verify BEFORE installing the local AutoConfig and distribution files.
    let valid = Command::new("/usr/bin/codesign")
        .args([
            "--verify",
            "--deep",
            "--strict",
            "-R=anchor apple generic and identifier \"org.mozilla.firefox\"",
        ])
        .arg(&app)
        .status()?;
    ensure!(
        valid.success(),
        "macOS could not verify the downloaded Firefox application"
    );
    Ok(core)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn selects_macos_runtime_at_the_catalina_boundary() {
        for version in ["10.13", "10.13.6\n", "10.14.6"] {
            assert_eq!(track(version).unwrap(), Track::HighSierra);
        }
        for version in ["10.15.7", "11.0", "26.2", "27.0.1\n", "28.0"] {
            assert_eq!(track(version).unwrap(), Track::Current);
        }
        for version in ["10.12.6", "10", "9.13", "", "10.x", "10.13.bad"] {
            assert!(track(version).is_err());
        }
    }
}
