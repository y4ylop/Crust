//! The initial Firefox runtime and both extensions come directly from Mozilla.
//! Verify the selected artifacts before publishing a runnable directory.
use crate::bundle::Bundle;
use crate::ui::Progress;
use anyhow::{Context, Result, ensure};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::Duration,
};

pub struct Package {
    pub name: &'static str,
    pub url: &'static str,
    sha256: &'static str,
    size: u64,
}
pub struct Addon {
    pub id: &'static str,
    pub package: Package,
}

#[cfg(any(windows, test))]
const WIN: Package = Package {
    name: "Firefox ESR for Windows",
    url: "https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/win64/en-US/Firefox%20Setup%20153.9.0esr.exe",
    sha256: "7d63bd167a5bd61fb3a2b3ce2e49f56c6f56a1a28472bb4284d63bfbefa002c0",
    size: 90_174_512,
};
#[cfg(target_os = "linux")]
const LINUX: Package = Package {
    name: "Firefox ESR for Linux",
    url: "https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/linux-x86_64/en-US/firefox-153.9.0esr.tar.xz",
    sha256: "59d3245692ab4522bac50a8fe06d55e5783f95fe0bae9416bc93b113d3d8bc99",
    size: 85_495_448,
};
pub const ADDONS: [Addon; 2] = [
    Addon {
        id: "uBlock0@raymondhill.net",
        package: Package {
            name: "uBlock Origin",
            url: "https://addons.mozilla.org/firefox/downloads/file/5440433/ublock_origin-1.78.0.xpi",
            sha256: "47351e2b1a14e7843153a2b8a7dc16d58b9152348abbf81562b631c818d06c2d",
            size: 4_637_675,
        },
    },
    Addon {
        id: "{446900e4-71c2-419f-a6a7-df9c091e268b}",
        package: Package {
            name: "Bitwarden",
            url: "https://addons.mozilla.org/firefox/downloads/file/5423211/bitwarden_password_manager-2026.11.2.xpi",
            sha256: "c14295d6e4f72220ad9123eb4ea79e081292c8573b7cb35aaa08febdbb843448",
            size: 28_736_225,
        },
    },
];

#[cfg(windows)]
pub const EXE: &str = "firefox.exe";
#[cfg(target_os = "linux")]
pub const EXE: &str = "firefox";

fn verify(package: &Package, path: &Path) -> Result<()> {
    let mut f = File::open(path)?;
    let mut digest = Sha256::new();
    let bytes = io::copy(&mut f, &mut digest)?;
    ensure!(
        bytes == package.size && format!("{:x}", digest.finalize()) == package.sha256,
        "{} failed verification. Setup stopped. Check your connection and get an updated Crust build if this persists.",
        package.name
    );
    Ok(())
}

fn download(package: &Package, file: &Path, progress: &Progress, from: u32, to: u32) -> Result<()> {
    progress.update(from, format!("Downloading {} …", package.name))?;
    #[cfg(windows)]
    let mut cmd = {
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new(crate::ui::system_curl()?);
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        cmd
    };
    #[cfg(target_os = "linux")]
    let mut cmd = Command::new("/usr/bin/curl");
    let mut child = cmd
        .args([
            "--disable",
            "--fail",
            "--silent",
            "--show-error",
            "--location",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--connect-timeout",
            "25",
            "--max-time",
            "900",
            "--retry",
            "2",
            "--output",
        ])
        .arg(file)
        .arg(package.url)
        .stdin(Stdio::null())
        .spawn()
        .context("Could not start the operating system's curl downloader")?;
    loop {
        if let Some(status) = child.try_wait()? {
            ensure!(
                status.success(),
                "Could not download {} from Mozilla (curl {status}). Check your connection and run Crust again.",
                package.name
            );
            break;
        }
        let received = fs::metadata(file)
            .map(|m| m.len())
            .unwrap_or(0)
            .min(package.size);
        let pct = from + ((to - from) as u64 * received / package.size) as u32;
        if let Err(cancel) = progress.update(
            pct,
            format!(
                "{}    ·    {:.1} / {:.1} MB",
                package.name,
                received as f64 / 1e6,
                package.size as f64 / 1e6
            ),
        ) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(cancel);
        }
        thread::sleep(Duration::from_millis(200));
    }
    progress.update(to, format!("Verifying {} …", package.name))?;
    verify(package, file)
}

#[cfg(any(windows, test))]
fn extract_windows(source: &Path, destination: &Path) -> Result<PathBuf> {
    // Mozilla wraps a 7-Zip archive in a signed executable. Extract the core
    // directory without executing the installer or registering a default browser.
    let bytes = fs::read(source)?;
    let start = bytes
        .windows(6)
        .position(|b| b == b"7z\xbc\xaf\x27\x1c")
        .context("Firefox archive header missing")?;
    let archive = bytes.get(start..).context("Bad archive offset")?;
    sevenz_rust2::decompress(io::Cursor::new(archive), destination)
        .context("Could not extract Firefox for Windows")?;
    Ok(destination.join("core"))
}

#[cfg(target_os = "linux")]
fn extract_linux(source: &Path, destination: &Path) -> Result<PathBuf> {
    let status = Command::new("/usr/bin/tar")
        .env_remove("TAR_OPTIONS")
        .env_remove("XZ_OPT")
        .env_remove("XZ_DEFAULTS")
        .env("PATH", "/usr/bin:/bin")
        .arg("-xJf")
        .arg(source)
        .arg("-C")
        .arg(destination)
        .arg("--no-same-owner")
        .status()?;
    ensure!(
        status.success(),
        "Could not unpack Firefox. Check that tar and xz are installed."
    );
    Ok(destination.join("firefox"))
}

pub fn install(root: &Path, progress: &Progress, selection: Bundle) -> Result<()> {
    #[cfg(windows)]
    let (engine, unpack) = (WIN, extract_windows);
    #[cfg(target_os = "linux")]
    let (engine, unpack) = (LINUX, extract_linux);
    let stage = tempfile::Builder::new()
        .prefix("install-")
        .tempdir_in(root)?;
    let archive = stage.path().join("runtime.bin");
    download(&engine, &archive, progress, 0, 62)?;
    progress.update(63, "Extracting Firefox ESR …".into())?;
    let core = unpack(&archive, stage.path())?;
    ensure!(
        core.join(EXE).is_file() && core.join("application.ini").is_file(),
        "Incomplete Firefox runtime"
    );
    let extensions = core.join("distribution/extensions");
    fs::create_dir_all(&extensions)?;
    selection.write(&core)?;
    for ((addon, chosen), (from, to)) in ADDONS
        .iter()
        .zip([selection.ublock(), selection.bitwarden()])
        .zip([(70, 75), (75, 99)])
    {
        if !chosen {
            continue;
        }
        let path = extensions.join(format!("{}.xpi", addon.id));
        download(&addon.package, &path, progress, from, to)?;
    }
    progress.update(100, "Finishing setup …".into())?;
    fs::rename(&core, root.join("runtime"))
        .context("Could not place the browser in the Crust folder")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_changed_downloads() {
        let f = tempfile::NamedTempFile::new().unwrap();
        fs::write(f.path(), b"bad").unwrap();
        let package = Package {
            name: "demo",
            url: "",
            size: 3,
            sha256: "0000",
        };
        assert!(verify(&package, f.path()).is_err());
    }

    #[test]
    #[ignore = "set CRUST_WIN_INSTALLER to the official Windows SFX"]
    fn real_windows_archive() -> Result<()> {
        let path = PathBuf::from(std::env::var_os("CRUST_WIN_INSTALLER").unwrap());
        verify(&WIN, &path)?;
        let dir = tempfile::tempdir()?;
        let core = extract_windows(&path, dir.path())?;
        for item in [
            "firefox.exe",
            "application.ini",
            "xul.dll",
            "updater.exe",
            "browser/omni.ja",
        ] {
            ensure!(core.join(item).is_file(), "missing {item}");
        }
        Ok(())
    }
}
