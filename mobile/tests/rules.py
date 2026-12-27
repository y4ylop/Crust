"""Exercise URL examples for the generated rules before native testing."""
import json
from pathlib import Path
import re
import sys


def check(folder):
    domains = (folder / "domains.txt").read_text().splitlines()
    rules = json.loads((folder / "Blockers.json").read_text())
    assert len(domains) == len(rules) > 0
    for host, rule in zip(domains, rules):
        assert rule["action"] == {"type": "block"}
        matches = re.compile(rule["trigger"]["url-filter"], re.IGNORECASE).search
        for url in [f"https://{host}/", f"http://a.b.{host}:8443/", f"https://{host.upper()}./"]:
            assert matches(url), url
        for url in [f"https://other{host}/", f"https://{host}.example.org/",
                    f"https://example.org/?next=https://{host}/", f"https://{host}@example.org/"]:
            assert not matches(url), url
    print(f"Checked {len(domains)} host patterns")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
