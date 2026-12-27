"""Exercise the comparison harness without starting a browser or accessing the network."""
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import memory


class ComparisonTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.cases = memory.locations(self.root, True, True)
        self.manifest = self.root / "memory-cases.txt"
        self.manifest.write_text("\n".join(self.cases) + "\n")
        for label, (runtime, profile) in self.cases.items():
            runtime.mkdir(parents=True)
            (runtime / "application.ini").write_text("BuildID=1234")
            profile.mkdir(parents=True)
            addons = [{"id": name, "version": "1", "location": "app-profile",
                       "active": True, "signedState": 2} for name in
                      ("uBlock0@raymondhill.net", "{446900e4-71c2-419f-a6a7-df9c091e268b}")]
            (profile / "extensions.json").write_text(json.dumps({
                "addons": [] if label == "Firefox-bare" else addons
            }))

    def test_prepare_builds_the_matching_case_and_stops_before_measurement(self):
        scratch = self.root / "scratch"
        clean, _ = self.cases["Firefox-bare"]
        runtime, _ = self.cases["Crust"]
        (runtime / "distribution/extensions").mkdir(parents=True)
        (runtime / "distribution/extensions/test.xpi").touch()

        def fake_launch(cmd, *, env, **kwargs):
            if "--setup-only" in cmd:
                dest = Path(env["XDG_DATA_HOME"]) / "crust-browser"
                shutil.copytree(runtime.parent, dest)
            else:
                profile = cmd[cmd.index("--profile") + 1]
                self.assertIn('"toolkit.telemetry.enabled", false', (profile / "user.js").read_text())
                label = "Firefox" if (cmd[0].parent / "distribution/extensions/test.xpi").exists() else "Firefox-bare"
                shutil.copyfile(self.cases[label][1] / "extensions.json", profile / "extensions.json")

        args = ["memory.py", "--prepare", str(scratch), "--crust", "crust",
                "--firefox", str(clean), "--bare"]
        with patch("sys.argv", args), patch.object(memory.subprocess, "run", fake_launch), \
                patch.object(memory, "measure") as measure, redirect_stdout(io.StringIO()):
            memory.main()
        measure.assert_not_called()
        self.assertEqual(memory.prepared(scratch), memory.locations(scratch, False, True))

    def test_prepared_run_skips_setup_and_uses_fresh_work_directory(self):
        args = ["memory.py", "--prepared", str(self.root), "--phase", "home"]
        with patch("sys.argv", args), patch.object(memory, "setup") as setup, \
                patch.object(memory, "measure") as measure, redirect_stdout(io.StringIO()):
            memory.main()
        setup.assert_not_called()
        work, cases, servers, phase = measure.call_args.args
        self.assertEqual((cases, servers, phase), (self.cases, [], "home"))
        self.assertNotEqual(work, self.root)
        self.assertFalse(work.exists())
        self.assertTrue(self.manifest.exists())

    def test_preparation_never_replaces_an_existing_folder(self):
        args = ["memory.py", "--prepare", str(self.root), "--crust", "crust", "--firefox", "esr"]
        with patch("sys.argv", args), patch.object(memory, "setup") as setup, \
                self.assertRaises(FileExistsError):
            memory.main()
        setup.assert_not_called()

    def test_unknown_case_is_rejected(self):
        self.manifest.write_text("Crust\nFirefox\n../another-profile\n")
        with self.assertRaises(ValueError):
            memory.prepared(self.root)

    def test_engine_and_extension_drift_are_rejected(self):
        runtime, profile = self.cases["Firefox"]
        with redirect_stdout(io.StringIO()):
            (runtime / "application.ini").write_text("BuildID=5678")
            with self.assertRaisesRegex(ValueError, "same ESR"):
                memory.verify(self.cases)
            (runtime / "application.ini").write_text("BuildID=1234")
            path = profile / "extensions.json"
            data = json.loads(path.read_text())
            for key, value in [("version", "2"), ("signedState", 0), ("active", False), ("id", "other")]:
                with self.subTest(key=key), self.assertRaisesRegex(ValueError, "Extension mismatch"):
                    changed = [data["addons"][0] | {key: value}, data["addons"][1]]
                    path.write_text(json.dumps({"addons": changed}))
                    memory.verify(self.cases)

    def test_startup_compares_home_and_one_page_with_rotating_launch_order(self):
        args = ["memory.py", "--prepared", str(self.root), "--phase", "startup"]
        with patch("sys.argv", args), patch.object(memory, "measure") as measure, \
                patch.object(memory, "ThreadingHTTPServer"), redirect_stdout(io.StringIO()):
            memory.main()
        self.assertEqual(measure.call_count, 6)
        for i, call in enumerate(measure.call_args_list):
            _, cases, servers, phase = call.args
            self.assertEqual(phase, "single" if i % 2 else "home")
            self.assertEqual(len(servers), i % 2)
            self.assertEqual(call.kwargs["repeat"], 1 + i // 2)
            self.assertEqual(next(iter(cases)), list(self.cases)[i // 2])

    def test_bundle_preparation_separates_installs_and_checks_exact_extension_choices(self):
        root = self.root / "bundles"
        choices = []

        def fake_launch(cmd, *, env, **kwargs):
            if "--setup-only" in cmd:
                choice = cmd[-1]
                self.assertEqual(cmd[-2], "--extensions")
                home = Path(env["XDG_DATA_HOME"])
                self.assertEqual(home, root / choice)
                runtime = home / "crust-browser/runtime"
                runtime.mkdir(parents=True)
                (runtime / "application.ini").write_text("BuildID=1234")
                (runtime.parent / "profiles").mkdir()
                choices.append(choice)
            else:
                profile = cmd[cmd.index("--profile") + 1]
                name = profile.parents[2].name
                addons = [{"id": addon, "version": "1", "location": "app-profile",
                           "active": True, "signedState": 2} for addon in memory.BUNDLES[name]]
                (profile / "extensions.json").write_text(json.dumps({"addons": addons}))

        args = ["memory.py", "--prepare", str(root), "--bundles", "--crust", "crust"]
        with patch("sys.argv", args), patch.object(memory.subprocess, "run", fake_launch), redirect_stdout(io.StringIO()):
            memory.main()
        self.assertEqual(choices, ["both", "ublock", "bitwarden", "none"])
        cases = memory.prepared(root)
        self.assertEqual(list(cases), choices)
        for label, (_, path) in cases.items():
            self.assertEqual(set(dict(memory.extensions(path))), memory.BUNDLES[label])
        for who in ("ublock", "none"):
            shutil.copyfile(cases["bitwarden"][1] / "extensions.json", cases[who][1] / "extensions.json")
            with redirect_stdout(io.StringIO()), self.assertRaisesRegex(ValueError, "Extension mismatch"):
                memory.verify(cases)
            (cases[who][1] / "extensions.json").write_text(json.dumps({"addons": [
                {"id": addon, "version": "1", "location": "app-profile", "active": True, "signedState": 2}
                for addon in memory.BUNDLES[who]]}))

    def test_bundle_choice_cannot_change_an_existing_comparison(self):
        for extra in [["--prepared", str(self.root)], ["--crust", "crust", "--bare"],
                      ["--crust", "crust", "--firefox", "esr"], ["--previous", "old"]]:
            with patch("sys.argv", ["memory.py", "--bundles", *extra]), patch("sys.stderr", io.StringIO()), \
                    self.assertRaises(SystemExit) as error:
                memory.main()
            self.assertEqual(error.exception.code, 2)

    def test_unsigned_extra_extension_is_rejected_even_on_bare_firefox(self):
        path = self.cases["Firefox-bare"][1] / "extensions.json"
        path.write_text(json.dumps({"addons": [{"id": "other", "version": "1", "active": True,
                                                "location": "app-profile", "signedState": 0}]}))
        with redirect_stdout(io.StringIO()), self.assertRaisesRegex(ValueError, "unsigned"):
            memory.verify(self.cases)
