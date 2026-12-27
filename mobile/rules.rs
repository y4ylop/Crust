// A host list is data, never a regular expression. Compile it on the build
// machine so neither app has to download rules or ship a filtering library.
use std::{collections::BTreeSet, env, fs, path::PathBuf};

fn valid(host: &str) -> bool {
    host.len() <= 253
        && host.contains('.')
        && host.split('.').all(|label| {
            (1..=63).contains(&label.len())
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        })
}

fn compile(input: &str) -> (String, String) {
    let mut hosts = BTreeSet::new();
    for host in input.lines() {
        assert!(valid(host), "Invalid host {host:?}");
        assert!(hosts.insert(host), "Duplicate host {host}");
    }
    assert!(!hosts.is_empty());
    let mut android = String::new();
    let mut rules = vec![];
    for host in &hosts {
        for (idx, _) in host.match_indices('.') {
            assert!(!hosts.contains(&host[idx + 1..]), "Redundant entry {host}");
        }
        android.push_str(host);
        android.push('\n');
        // Restrict matching to the authority. A query parameter containing a
        // blocked URL must never block an unrelated page.
        let literal = host.replace('.', r"\\.");
        rules.push(format!(
            r#"  {{"trigger":{{"url-filter":"^https?://([a-z0-9._-]*\\.)?{literal}\\.?[/:]"}},"action":{{"type":"block"}}}}"#
        ));
    }
    (android, format!("[\n{}\n]\n", rules.join(",\n")))
}

fn main() -> std::io::Result<()> {
    let out = PathBuf::from(env::args_os().nth(1).expect("output directory"));
    let (domains, rules) = compile(include_str!("domains.txt"));
    fs::create_dir_all(&out)?;
    fs::write(out.join("domains.txt"), domains)?;
    fs::write(out.join("Blockers.json"), rules)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_literal_hostnames() {
        for bad in [
            "", "com", "*.net", "a..b", "a.b/", "x.-z", "x.z-", "X.z", "x.é", "a.\"b",
        ] {
            assert!(!valid(bad), "{bad}");
        }
        assert!(valid("ads.example-1.com"));
    }

    #[test]
    fn shared_list() {
        let input = include_str!("domains.txt");
        let (domains, rules) = compile(input);
        assert_eq!(domains, input);
        assert_eq!(rules.matches("url-filter").count(), input.lines().count());
    }

    #[test]
    #[should_panic(expected = "Redundant entry")]
    fn rejects_duplicate_coverage() {
        compile("example.com\nads.example.com");
    }
}
