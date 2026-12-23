#[cfg(target_os = "linux")]
use anyhow::Result;
#[cfg(target_os = "linux")]
use std::path::Path;

#[cfg(windows)]
mod win;
#[cfg(windows)]
pub use win::*;

#[cfg(target_os = "linux")]
#[derive(Default)]
pub struct Progress {
    _private: (),
}

#[cfg(target_os = "linux")]
impl Progress {
    pub fn update(&self, pct: u32, message: String) -> Result<()> {
        eprint!("\r{pct:3}%  {message:60}");
        Ok(())
    }
}

#[cfg(target_os = "linux")]
pub fn setup(root: &Path) -> Result<bool> {
    eprintln!("Setting up Crust in {}", root.display());
    let result = crate::install::install(root, &Progress::default());
    eprintln!();
    result.map(|_| true)
}

#[cfg(target_os = "linux")]
pub fn show(message: &str, error: bool) {
    if error {
        eprintln!("{message}");
    } else {
        println!("{message}");
    }
}
