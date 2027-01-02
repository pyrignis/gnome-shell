# Development

## Prerequisites

### uv

[uv](https://docs.astral.sh/uv/) is required for packaging:

- `./scripts/package_extension.sh` uses `uv run --no-project python3` to read `metadata.json` and to run `scripts/zip_archive.py` in lightweight mode.

### GNOME tools and Gettext

By default, the packaging script uses `gnome-extensions pack` when the command is available and falls back to Python's standard `zipfile` module otherwise. The explicit `--zip-only` mode always uses `zipfile`, even when GNOME Shell is installed; it requires neither GNOME Shell nor a `zip` executable. Both paths compile the catalogs from `po/` in a staging directory. CI (parent harness and the release workflow) uses this lightweight mode, installs Gettext, and does not install GNOME Shell.

- `gnome-shell` is optional and only needed for the default `gnome-extensions pack` path.
- `gettext` provides `xgettext` and `msgmerge` for `scripts/update_translations.sh`, and `msgfmt` for compiling catalogs during packaging.

On Fedora, install `gettext` for packaging and translation regeneration. The `gnome-shell` package is optional for the default path; no `zip` package is needed.

## Where the tests live

Unit tests (JavaScript with mocked GNOME Shell 45+ APIs), archive validation, the Shexli static-analyzer gate and routine CI are maintained in the parent harness workspace `pyrignis/gnome-shell-extensions` (private), which pins this repository as a submodule by SHA and runs its own CI on the pinned commit (phase E4, parent issue #7). The JavaScript tests moved there in phase E4a and run against this repository's runtime directory; this repository keeps no test copies. Node.js 22 is required there, not here.

To run the full check chain on a pinned SHA, use the parent workspace commands from the parent repository root: `./scripts/test.sh`, `./scripts/build.sh`, `./scripts/validate.sh`, `./scripts/gate.sh`.

## Packaging

```sh
./scripts/update_translations.sh   # Refresh PO catalogs after string changes
./scripts/package_extension.sh     # Compile catalogs and build the ZIP
./scripts/package_extension.sh --zip-only   # Lightweight build without GNOME tools
```

`./scripts/update_translations.sh` refreshes `po/messages.pot` and the existing PO catalogs when translatable strings change. Review the resulting catalog diffs before committing them.

`./scripts/package_extension.sh` creates `french-republican-calendar@pyrignis.github.io.zip` and compiles the catalogs from `po/` in a staging directory on every build. Compiled `.mo` files are build artifacts, not tracked sources. The default path uses `gnome-extensions pack --podir --gettext-domain` when available; `--zip-only` compiles the catalogs with `msgfmt` and uses the Python `zipfile` packager in `scripts/zip_archive.py`. The script only builds: archive validation is performed by the parent harness, not here.

The `gnome-extension.json` manifest declares the build, archive-validation, and Shexli contracts consumed by the parent `pyrignis/gnome-shell-extensions` workspace; its declared build command is `./scripts/package_extension.sh --zip-only`.

## `StButton` child ownership

`St.Button` extends `StBin`. Register a label with `set_child()` (or the `child` property), not generic `add_child()`. On GNOME 45, `StBin` container removal only detaches the child recorded by `set_child()`; using `add_child()` can make `clutter_actor_dispose` abort during disable. The regression test `offset button registers its label through StBin.set_child for GNOME 45 teardown` guards this API contract; it is maintained in the parent harness (`tests/extensions/french-republican-calendar/` there).

Sources: [GNOME Shell 45.10 — `StButton` extends `StBin`](https://github.com/GNOME/gnome-shell/blob/45.10/src/st/st-button.c#L92) and [`StBin` container removal](https://github.com/GNOME/gnome-shell/blob/45.10/src/st/st-bin.c#L73-L80).

## CI and releases

Routine CI (tests, packaging, archive validation, Shexli gate) runs in the parent harness workspace on the pinned SHA of this repository; a pull request here does not trigger it — extension changes must be accompanied by a parent pull request that reviews and updates the submodule gitlink. This repository keeps a single workflow, [.github/workflows/release.yml](.github/workflows/release.yml): on a pushed tag `v*` it rebuilds the archive from the tagged commit and attaches it to a GitHub release. It does not validate the archive — see the mandatory pre-tag checklist in [PUBLISHING.md](PUBLISHING.md).

## Real Shell tests on Wayland

- Distinguish static checks, mocked tests (maintained in the parent harness) and validation in a real GNOME Shell.
- The parent harness provides the disposable-container real-Shell runner (`scripts/smoke.sh` in the parent workspace) used for the strict GNOME 45–51 validation runs; prefer it over host-session procedures.
- **Use a new nested GNOME Shell with `--devkit` first.** Do not ask for a logout/login for routine tests or to reload the host shell.
- The GJS guide explains that the JavaScript engine cannot unload ESM code: start a **new GNOME Shell process** after code changes. `gnome-extensions disable` followed by `enable` changes the extension lifecycle but does not guarantee that the module or its metadata is reloaded. Start a fresh test process after each change instead of repeating only disable/enable. This workflow is derived from the guide and has not been tested on the reference machine.
- The following command is documented for GNOME 49 and later, but **has not been tested on the reference machine**:

  ```sh
  dbus-run-session gnome-shell --devkit --wayland
  ```

  Installing or running the development kit requires separate approval. Validate the `mutter-devkit` prerequisite on the machine before use. The command creates a new D-Bus session, but the guide warns that the nested shell is **not fully isolated**: check its effects on the host profile and installed extensions before installing or enabling anything. Running it from a terminal does not reload the host shell.
- Do not use D-Bus `ReloadExtension` (which returns `NOT_SUPPORTED` in GNOME Shell 51.2), `Eval` or Looking Glass to clear the ESM cache, `Meta.restart` or Alt+F2 `r` on Wayland, or import/cache/evaluation hacks. The older `--nested` and Xephyr approaches are not validated for GNOME Shell 51.2.
- `gnome-shell-test-tool --headless --extension <package> <AUTOMATION_SCRIPT>` is a secondary option for an automated test in a new process, not an interactive reload. It has not been tested here. An automation script is mandatory; the tool uses a temporary XDG directory and a keyfile GSettings backend, but mocked services may be required.
- For strict host-profile isolation, prefer a validated MDK/Toolbx procedure or the temporary environment provided by `gnome-shell-test-tool`. No Toolbx command for Fedora 51.2 has been validated.
- Only consider a host logout/login when the maintainer explicitly requests a test that must target the host shell, after saving work and obtaining explicit approval. This is not the routine workflow.

Sources:

- [GJS debugging guide](https://gjs.guide/extensions/development/debugging.html) and [GJS testing guide](https://gjs.guide/extensions/development/creating.html#testing-the-extension).
- [GNOME 50 restart changes](https://gjs.guide/extensions/upgrading/gnome-shell-50.html#restart).
- [GNOME Shell 51.2 extension loading and cache](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/extensionSystem.js#L389-L517).
- [`Eval` guard](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/shellDBus.js#L72-L92) and [`ReloadExtension` implementation](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/shellDBus.js#L492-L496).
- [`gnome-shell-test-tool` options](https://github.com/GNOME/gnome-shell/blob/51.2/src/gnome-shell-test-tool.in#L228-L258).

## Local installation for testing

Build the archive with `./scripts/package_extension.sh` or download it from a GitHub release. Installation and enabling change extension state and require the appropriate approval. Run the following commands **only in the approved test environment described above**, not as a host-shell reload procedure:

```sh
gnome-extensions install french-republican-calendar@pyrignis.github.io.zip
gnome-extensions enable french-republican-calendar@pyrignis.github.io
```

Before using `--force`, back up the currently installed version outside `~/.local/share/gnome-shell/extensions/` and keep a restoration plan. After installation:

- compare the installed code with the commit being tested;
- use `gnome-extensions info french-republican-calendar@pyrignis.github.io` to confirm that the extension is enabled and `ACTIVE`;
- visually check the panel label, menu opening, date navigation, disable/re-enable and lock/unlock when relevant;
- clearly identify any experimental version and keep its restoration plan.

See [PUBLISHING.md](PUBLISHING.md) for the extensions.gnome.org submission procedure.

## AppImage troubleshooting

### `LD_LIBRARY_PATH` breaking host GNOME commands

When the Vibe Desktop AppImage (or any AppImage) is run, it can export an `LD_LIBRARY_PATH` (and `PYTHONPATH`) pointing to its bundled libraries. If a terminal inherits these variables, host GNOME commands may fail with errors such as:

```
version 'CXXABI_1.3.15' not found
```

To run GNOME commands from such a terminal, strip the leaked variables with `env -u`:

```sh
# Check extension status
env -u LD_LIBRARY_PATH -u PYTHONPATH gnome-extensions info french-republican-calendar@pyrignis.github.io

# Build the package
env -u LD_LIBRARY_PATH -u PYTHONPATH ./scripts/package_extension.sh
```

The same pattern applies to any other host command that fails with a library version error after running an AppImage.
