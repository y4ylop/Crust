//! Keep the standalone launcher usable on a terminal without a GUI toolkit.
use crate::bundle::Bundle;
use anyhow::{Context, Result, bail, ensure};
use std::{
    env,
    io::{IsTerminal, Write},
    path::Path,
    process::{Child, Command, Stdio},
    sync::Mutex,
};

fn graphical() -> bool {
    env::var_os("MOZ_HEADLESS").is_none()
        && (env::var_os("DISPLAY").is_some() || env::var_os("WAYLAND_DISPLAY").is_some())
}

fn zenity() -> Command {
    let mut command = Command::new("zenity");
    command.arg("--title=Crust").arg("--width=440");
    command
}

fn dialog(command: &mut Command) -> Result<Option<String>> {
    let output = command
        .output()
        .context("Install zenity for graphical dialogs or run crust --profile NAME.")?;
    match output.status.code() {
        Some(0) => Ok(Some(String::from_utf8(output.stdout)?.trim().to_owned())),
        Some(1) => Ok(None),
        _ => bail!("Cannot show the Crust dialog. Run crust --profile NAME from a terminal."),
    }
}

pub fn shift_down() -> bool {
    false
}

pub fn choose(names: &[String]) -> Result<Option<Vec<String>>> {
    ensure!(
        graphical(),
        "Open a desktop session or use crust --profile NAME."
    );
    let mut picker = zenity();
    picker.args([
        "--list",
        "--height=390",
        "--text=Open a profile or create a separate one.",
        "--column=Key",
        "--column=Profile",
        "--hide-column=1",
        "--print-column=1",
        "--ok-label=Open",
    ]);
    for (i, name) in names.iter().enumerate() {
        picker.arg(i.to_string()).arg(format!("Profile · {name}"));
    }
    picker.args([
        "create",
        "New profile…",
        "private",
        "Private window · personal",
        "check",
        "Check extensions · personal",
    ]);
    let Some(choice) = dialog(&mut picker)? else {
        return Ok(None);
    };
    let args = match choice.as_str() {
        "create" => {
            let Some(name) = dialog(zenity().args([
                "--entry",
                "--text=Profile name (letters, digits, hyphens or underscores)",
                "--ok-label=Create",
            ]))?
            else {
                return Ok(None);
            };
            vec!["--profile".into(), crate::profile_name(&name)?]
        }
        "check" => vec!["--check".into()],
        "private" => vec!["--private".into()],
        "" => return Ok(None),
        _ => {
            let profile = names
                .get(choice.parse::<usize>()?)
                .context("Invalid profile")?;
            vec!["--profile".into(), profile.clone()]
        }
    };
    Ok(Some(args))
}

pub fn welcome() -> Result<Option<Bundle>> {
    if !graphical() || zenity().arg("--version").output().is_err() {
        return Ok(Some(Bundle::Both));
    }
    let selection = dialog(zenity().args([
        "--list",
        "--checklist",
        "--height=300",
        "--ok-label=Set up Crust",
        "--text=Welcome to Crust\n\nChoose extensions for this installation. Crust will download Firefox ESR and your selection from Mozilla.",
        "--column=Install",
        "--column=Extension",
        "--print-column=2",
        "--separator=|",
        "TRUE", "uBlock Origin",
        "TRUE", "Bitwarden",
    ]))?;
    Ok(selection.map(
        |s| match (s.contains("uBlock Origin"), s.contains("Bitwarden")) {
            (true, true) => Bundle::Both,
            (true, false) => Bundle::Ublock,
            (false, true) => Bundle::Bitwarden,
            _ => Bundle::None,
        },
    ))
}

#[derive(Default)]
pub struct Progress {
    window: Mutex<Option<Child>>,
}

impl Progress {
    pub fn update(&self, pct: u32, message: String) -> Result<()> {
        let mut lock = self.window.lock().unwrap();
        if let Some(window) = lock.as_mut() {
            ensure!(window.try_wait()?.is_none(), "Setup cancelled");
            let input = window.stdin.as_mut().context("Setup window closed")?;
            writeln!(input, "# {message}\n{pct}").context("Setup cancelled")?;
        } else {
            eprint!("\r{pct:3}%  {message:60}");
        }
        Ok(())
    }
}

pub fn setup(root: &Path, selection: Bundle) -> Result<bool> {
    let mut progress = Progress::default();
    if graphical() && !std::io::stderr().is_terminal() {
        *progress.window.get_mut().unwrap() = zenity()
            .args([
                "--progress",
                "--text=Setting up Crust…",
                "--percentage=0",
                "--auto-close",
            ])
            .stdin(Stdio::piped())
            .spawn()
            .ok();
    }
    let result = crate::install::install(root, &progress, selection);
    if let Some(mut child) = progress.window.into_inner().unwrap() {
        drop(child.stdin.take());
        if result.is_err() {
            let _ = child.kill();
        }
        let _ = child.wait();
    } else {
        eprintln!();
    }
    result.map(|_| true)
}

pub fn show(message: &str, error: bool) {
    if graphical()
        && !std::io::stdout().is_terminal()
        && zenity()
            .arg(if error { "--error" } else { "--info" })
            .args(["--no-markup", "--text", message])
            .status()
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
