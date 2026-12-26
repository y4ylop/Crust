#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(not(any(
    all(target_arch = "x86_64", any(windows, target_os = "linux")),
    all(
        target_os = "macos",
        any(target_arch = "x86_64", target_arch = "aarch64")
    )
)))]
compile_error!("Crust supports Windows and Linux x86-64, and Intel and Apple silicon Macs.");

mod bundle;
mod home;
mod install;
#[cfg(any(target_os = "macos", test))]
mod macos;
mod profile;
#[cfg(test)]
mod smoke;
mod ui;
use crate::bundle::Bundle;
use anyhow::{Context, Result, bail, ensure};
use std::{
    env, fs,
    path::PathBuf,
    process::{Command, ExitCode},
};

const HELP: &str = "Crust 0.6.0

crust [--profile NAME] [--private | --addons | --check | --setup-only] [https://example.org]

Use a separate profile for work or personal browsing. The default is personal.
Use --addons to manage extensions or --check to read the last saved status.
Use --setup-only to download and prepare the browser without launching it.
Use --choose to open the profile picker. On Windows you can also hold Shift.
First install only: --extensions both|ublock|bitwarden|none";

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
    bundle: Option<Bundle>,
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

fn web_address(s: &str) -> bool {
    let Some((scheme, rest)) = s.split_once("://") else {
        return false;
    };
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    (scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https"))
        && !host.is_empty()
        && !host.contains('@')
        && !s
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || matches!(c, '"' | '\\'))
}

fn parse(args: Vec<String>) -> Result<Options> {
    // Desktop handlers accept one web URL. Never interpret its contents as
    // launcher switches. A menu launch expands %u to zero arguments.
    if args.first().is_some_and(|s| s == "--open-url") {
        ensure!(
            args.len() == 1 || (args.len() == 2 && web_address(&args[1])),
            "Expected one HTTP or HTTPS address."
        );
        return Ok(Options {
            profile: "personal".into(),
            mode: Mode::Browse,
            url: args.get(1).cloned(),
            bundle: None,
        });
    }
    let mut it = args.into_iter();
    let mut mode = Mode::Browse;
    let mut profile = None;
    let mut url = None;
    let mut bundle = None;
    while let Some(s) = it.next() {
        let next_mode = match s.as_str() {
            "--extensions" => {
                ensure!(bundle.is_none(), "Choose the extensions only once.");
                bundle = Some(Bundle::parse(
                    &it.next().context("Missing extension choice")?,
                )?);
                continue;
            }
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
            _ if web_address(&s) => {
                ensure!(url.is_none(), "Supply one web URL.");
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
        bundle,
        profile: profile.unwrap_or_else(|| "personal".into()),
        mode,
        url,
    })
}

fn data_dir() -> Result<PathBuf> {
    #[cfg(target_os = "macos")]
    let root = macos::root()?;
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
    let args = if args == ["--choose"] || (args.is_empty() && ui::shift_down()) {
        let Some(reply) = ui::choose(&profile::names(&data_dir()?.join("profiles"))?)? else {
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
        if !runtime.exists() {
            let selection = match opt.bundle {
                Some(choice) => choice,
                None if opt.mode == Mode::Setup => Bundle::Both,
                None => {
                    let Some(choice) = ui::welcome()? else {
                        return Ok(ExitCode::SUCCESS);
                    };
                    choice
                }
            };
            if !ui::setup(&root, selection)? {
                return Ok(ExitCode::SUCCESS);
            }
        }
        let selection = Bundle::read(&runtime)?;
        ensure!(
            opt.bundle.is_none_or(|value| value == selection),
            "Crust is already installed. Use --addons to manage extensions for this profile."
        );
        ensure!(
            exe.is_file()
                && install::resources(&runtime)
                    .join("application.ini")
                    .is_file(),
            "The Crust runtime is incomplete. Close Crust, rename the runtime folder to runtime-old, then reopen Crust. Keep profiles in place."
        );
        profile::create(&path, selection)?;
        home::install(&install::resources(&runtime), &path)?;
    }
    if opt.mode == Mode::Setup {
        ui::show("Setup finished. Launch Crust to open the profile.", false);
        return Ok(ExitCode::SUCCESS);
    }

    let mut cmd = Command::new(&exe);
    cmd.current_dir(&runtime).arg("--profile").arg(&path);
    #[cfg(target_os = "linux")]
    cmd.args(["--class", "Crust", "--name", "crust"])
        .env("MOZ_DESKTOP_FILE_NAME", "crust")
        .env("MOZ_APP_REMOTINGNAME", "crust");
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
        if opt.mode == Mode::Browse {
            cmd.arg("--new-tab");
        }
        cmd.arg(url);
    }
    #[cfg(target_os = "macos")]
    {
        // Leave the browser running independently of the Finder launcher.
        cmd.spawn()
            .context("Could not open the Crust runtime on this Mac")?;
    }
    #[cfg(not(target_os = "macos"))]
    {
        let status = cmd
            .status()
            .context("Could not start the Crust Firefox runtime")?;
        ensure!(
            status.success(),
            "The browser exited with {status}. If a window is already open, switch to it."
        );
    }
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
    fn desktop_links_are_data_only() {
        let run = |args: &[&str]| {
            parse(
                std::iter::once("--open-url".into())
                    .chain(args.iter().map(|s| s.to_string()))
                    .collect(),
            )
        };
        assert_eq!(run(&[]).unwrap().url, None);
        let link = "https://example.org/a%20b?q=test&ref=browser#section";
        assert_eq!(run(&[link]).unwrap().url.as_deref(), Some(link));
        for arg in [
            "--private",
            "about:config",
            "https:///bad",
            "https://host/ bad",
            "https://test@site.test",
            "http://host/\"test",
            "file:///tmp/x",
        ] {
            assert!(run(&[arg]).is_err());
        }
        assert!(run(&[link, "--private"]).is_err());
    }
    #[test]
    fn first_run_flags_are_validated() {
        let options = parse(vec![
            "--extensions".into(),
            "none".into(),
            "--setup-only".into(),
        ])
        .unwrap();
        assert_eq!(options.bundle, Some(Bundle::None));
        assert!(parse(vec!["--extensions".into(), "random".into()]).is_err());
        assert!(
            parse(vec![
                "--extensions".into(),
                "ublock".into(),
                "--extensions".into(),
                "none".into()
            ])
            .is_err()
        );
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
