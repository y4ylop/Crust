#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(not(all(target_arch = "x86_64", any(windows, target_os = "linux"))))]
compile_error!("Crust currently packages Firefox for x86-64 Windows and Linux only.");

mod home;
mod install;
mod profile;
#[cfg(test)]
mod smoke;
mod ui;
use anyhow::{Context, Result, bail, ensure};
use std::{
    env, fs,
    path::PathBuf,
    process::{Command, ExitCode},
};

const HELP: &str = "Crust 0.2.0

crust [--profile NAME] [--private | --addons | --check | --setup-only] [https://example.org]

Use a separate profile for work or personal browsing. The default is personal.
Use --addons to manage extensions or --check to read the last saved status.
Use --setup-only to download and prepare the browser without launching it.
On Windows, hold Shift when you launch Crust to choose a profile.";

#[derive(Debug, Default, PartialEq)]
enum Mode {
    #[default]
    Browse,
    Private,
    Addons,
    Check,
    Setup,
    Help,
}

#[derive(Debug)]
struct Options {
    profile: String,
    mode: Mode,
    url: Option<String>,
}

fn profile_name(raw: &str) -> Result<String> {
    let name = raw.to_ascii_lowercase();
    ensure!(
        (1..=32).contains(&name.len())
            && name
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'),
        "Use 1 to 32 letters, numbers, underscores or hyphens for a profile name."
    );
    ensure!(
        !matches!(name.as_str(), "con" | "aux" | "prn" | "nul")
            && !(name.len() == 4
                && (name.starts_with("com") || name.starts_with("lpt"))
                && name.as_bytes()[3].is_ascii_digit()),
        "That profile name is reserved on Windows."
    );
    Ok(name)
}

fn parse(args: Vec<String>) -> Result<Options> {
    let mut it = args.into_iter();
    let mut mode = Mode::Browse;
    let mut profile = None;
    let mut url = None;
    while let Some(s) = it.next() {
        let next_mode = match s.as_str() {
            "--profile" => {
                ensure!(profile.is_none(), "Supply a single profile.");
                profile = Some(profile_name(&it.next().context("Missing profile name")?)?);
                continue;
            }
            "--private" => Mode::Private,
            "--addons" => Mode::Addons,
            "--check" => Mode::Check,
            "--setup-only" => Mode::Setup,
            "--help" | "-h" => Mode::Help,
            _ if s.starts_with("http://") || s.starts_with("https://") => {
                ensure!(
                    url.is_none() && !s.contains(['\r', '\n', '\0']) && !s.ends_with("://"),
                    "Supply one web URL."
                );
                url = Some(s);
                continue;
            }
            _ => bail!("Unknown option or unsupported URL.\n\n{HELP}"),
        };
        ensure!(mode == Mode::Browse, "Choose one launch mode.");
        mode = next_mode;
    }
    ensure!(
        url.is_none() || matches!(mode, Mode::Browse | Mode::Private),
        "This mode takes no URL."
    );
    Ok(Options {
        profile: profile.unwrap_or_else(|| "personal".into()),
        mode,
        url,
    })
}

fn data_dir() -> Result<PathBuf> {
    #[cfg(windows)]
    let root = PathBuf::from(env::var_os("LOCALAPPDATA").context("LOCALAPPDATA missing")?)
        .join("CrustBrowser");
    #[cfg(target_os = "linux")]
    let root = env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| env::var_os("HOME").map(|p| PathBuf::from(p).join(".local/share")))
        .context("HOME missing")?
        .join("crust-browser");
    ensure!(
        root.is_absolute(),
        "An absolute user data directory is required."
    );
    Ok(root)
}

fn run(args: Vec<String>) -> Result<ExitCode> {
    #[cfg(windows)]
    let args = if args == ["--choose"] || (args.is_empty() && ui::shift_down()) {
        let Some(reply) = ui::choose()? else {
            return Ok(ExitCode::SUCCESS);
        };
        reply
    } else {
        args
    };

    let opt = parse(args)?;
    if opt.mode == Mode::Help {
        ui::show(HELP, false);
        return Ok(ExitCode::SUCCESS);
    }
    let root = data_dir()?;
    let path = root.join("profiles").join(&opt.profile);
    if opt.mode == Mode::Check {
        let (report, ok) = profile::status(&path)?;
        ui::show(
            &format!(
                "Last saved status for {}\n\n{report}\nOpen about:addons for current details.",
                opt.profile
            ),
            !ok,
        );
        return Ok(if ok {
            ExitCode::SUCCESS
        } else {
            ExitCode::from(2)
        });
    }
    let runtime = root.join("runtime");
    let exe = runtime.join(install::EXE);
    {
        let mut builder = fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        builder.recursive(true).create(&root)?;
        let lock = fs::File::options()
            .create(true)
            .read(true)
            .write(true)
            .truncate(false)
            .open(root.join(".setup.lock"))?;
        lock.try_lock()
            .context("Crust setup is already running. Wait for it to finish, then try again.")?;
        if !runtime.exists() && !ui::setup(&root)? {
            return Ok(ExitCode::SUCCESS);
        }
        ensure!(
            exe.is_file() && runtime.join("application.ini").is_file(),
            "The Crust runtime is incomplete. Close Crust, rename the runtime folder to runtime-old, then reopen Crust. Keep profiles in place."
        );
        profile::create(&path)?;
        home::install(&runtime, &path)?;
    }
    if opt.mode == Mode::Setup {
        ui::show(
            "Setup finished. Launch Crust to initialize the extensions.",
            false,
        );
        return Ok(ExitCode::SUCCESS);
    }

    let mut cmd = Command::new(&exe);
    cmd.current_dir(&runtime).arg("--profile").arg(&path);
    match opt.mode {
        Mode::Private => {
            cmd.arg("--private-window");
        }
        Mode::Addons => {
            cmd.arg("about:addons");
        }
        _ => {}
    }
    if let Some(url) = opt.url {
        cmd.arg(url);
    }
    let status = cmd
        .status()
        .context("Could not start the Crust Firefox runtime")?;
    ensure!(
        status.success(),
        "The browser exited with {status}. If a window is already open, switch to it."
    );
    Ok(ExitCode::SUCCESS)
}

fn main() -> ExitCode {
    let args = env::args_os()
        .skip(1)
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    match run(args) {
        Ok(code) => code,
        Err(err) => {
            ui::show(&format!("{err:#}"), true);
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_traversal_and_windows_devices() {
        for s in [
            "",
            ".",
            "../x",
            "C:\\Windows",
            "NUL",
            "lpt1",
            "aux",
            "name:foo",
            "con.txt",
        ] {
            assert!(profile_name(s).is_err(), "{s}");
        }
        assert_eq!(profile_name("Work_2").unwrap(), "work_2");
    }
    #[test]
    fn passes_only_web_links() {
        for s in [
            "file:///tmp/a",
            "--start-debugger-server",
            "javascript:1",
            "data:text/plain,x",
            "https://",
        ] {
            assert!(parse(vec![s.into()]).is_err());
        }
        let opt = parse(vec!["--private".into(), "https://example.org".into()]).unwrap();
        assert_eq!(opt.mode, Mode::Private);
        assert!(parse(vec!["--check".into(), "--addons".into()]).is_err());
    }
}
