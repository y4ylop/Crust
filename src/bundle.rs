//! The ESR distribution directory is shared by this user's Crust profiles.
//! Choose its initial extensions once. Later changes belong to Firefox.
use anyhow::{Context, Result, bail};
use std::{fs, path::Path};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Bundle {
    #[default]
    Both,
    Ublock,
    Bitwarden,
    None,
}

impl Bundle {
    pub fn parse(value: &str) -> Result<Self> {
        match value {
            "both" => Ok(Self::Both),
            "ublock" => Ok(Self::Ublock),
            "bitwarden" => Ok(Self::Bitwarden),
            "none" => Ok(Self::None),
            _ => bail!("Choose both, ublock, bitwarden or none for --extensions."),
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Both => "both",
            Self::Ublock => "ublock",
            Self::Bitwarden => "bitwarden",
            Self::None => "none",
        }
    }

    pub fn ublock(self) -> bool {
        matches!(self, Self::Both | Self::Ublock)
    }
    pub fn bitwarden(self) -> bool {
        matches!(self, Self::Both | Self::Bitwarden)
    }

    pub fn read(dir: &Path) -> Result<Self> {
        match fs::read_to_string(dir.join(".crust-extensions")) {
            // Earlier releases always installed both.
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Self::Both),
            Err(e) => Err(e).context("Cannot read the original extension selection"),
            Ok(value) => Self::parse(value.trim()),
        }
    }
    pub fn write(self, dir: &Path) -> Result<()> {
        fs::write(dir.join(".crust-extensions"), self.name())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remember_choices_and_handle_old_installations() -> Result<()> {
        let dir = tempfile::tempdir()?;
        assert_eq!(Bundle::read(dir.path())?, Bundle::Both);
        for choice in [
            Bundle::None,
            Bundle::Bitwarden,
            Bundle::Ublock,
            Bundle::Both,
        ] {
            choice.write(dir.path())?;
            assert_eq!(Bundle::read(dir.path())?, choice);
        }
        assert!(Bundle::parse("all").is_err());
        Ok(())
    }
}
