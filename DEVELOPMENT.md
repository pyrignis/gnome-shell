# Development

## Prerequisites

### Node.js and npm

[Node.js 22](https://nodejs.org/) (with npm) is required for the JavaScript checks. This is the exact major version used by CI (see `node-version: 22` in [.github/workflows/ci.yml](.github/workflows/ci.yml)).

- `npm run check` validates the JavaScript syntax with `node --check`.
- `npm test` loads the real `extension.js` with mocked GNOME Shell 45+ APIs. It checks the extension lifecycle, the original calendar calculations, historical dates, offset controls, metadata, and required runtime files.

### uv

[uv](https://docs.astral.sh/uv/) is required for packaging and static analysis:

- `./scripts/package_extension.sh` uses `uv run --no-project python3` to read `metadata.json`, run `scripts/validate_archive.py`, and run `scripts/zip_archive.py` in lightweight mode.
- Shexli (the extensions.gnome.org static analyzer) is run with `uvx --from shexli shexli <archive>.zip`.

### GNOME tools and Gettext

By default, the packaging script uses `gnome-extensions pack` when the command is available and falls back to Python's standard `zipfile` module otherwise. The explicit `--zip-only` mode always uses `zipfile`, even when GNOME Shell is installed; it requires neither GNOME Shell nor a `zip` executable. Both paths compile the catalogs from `po/` in a staging directory. CI uses this lightweight mode, installs Gettext, and does not install GNOME Shell.

- `gnome-shell` is optional and only needed for the default `gnome-extensions pack` path.
- `gettext` provides `xgettext` and `msgmerge` for `scripts/update_translations.sh`, and `msgfmt` for compiling catalogs during packaging.

On Fedora, install `gettext` for packaging and translation regeneration. The `gnome-shell` package is optional for the default path; no `zip` package is needed.

## Tests and packaging

```sh
npm run check        # JavaScript syntax check
npm test             # Unit tests with mocked GNOME Shell APIs
./scripts/update_translations.sh   # Refresh PO catalogs after string changes
./scripts/package_extension.sh     # Compile catalogs, build and validate the ZIP
./scripts/package_extension.sh --zip-only   # Lightweight build without GNOME tools
```

`./scripts/update_translations.sh` refreshes `po/messages.pot` and the existing PO catalogs when translatable strings change. Review the resulting catalog diffs before committing them.

`./scripts/package_extension.sh` creates `french-republican-calendar@pyrignis.github.io.zip` and compiles the catalogs from `po/` in a staging directory on every build. Compiled `.mo` files are build artifacts, not tracked sources. The default path uses `gnome-extensions pack --podir --gettext-domain` when available; `--zip-only` compiles the catalogs with `msgfmt` and uses the Python `zipfile` packager in `scripts/zip_archive.py`. Both paths validate the archive with `scripts/validate_archive.py` unless `--build-only` is specified.

The `gnome-extension.json` manifest declares the build, test, archive-validation, and Shexli contracts consumed by the parent `pyrignis/gnome-shell-extensions` workspace. Standalone commands remain supported for independent extension development; legacy tools are removed only after their replacement and callers have been reviewed.

To build the same archive without running the legacy validator, use:

```sh
./scripts/package_extension.sh --build-only --zip-only
```

The default invocation remains **build + validate**. The parent workspace runs the build-only, zip-only form and performs validation with its own shared tooling. Both flags are accepted in either order.

### `StButton` child ownership

`St.Button` extends `StBin`. Register a label with `set_child()` (or the `child` property), not generic `add_child()`. On GNOME 45, `StBin` container removal only detaches the child recorded by `set_child()`; using `add_child()` can make `clutter_actor_dispose` abort during disable. The regression test `offset button registers its label through StBin.set_child for GNOME 45 teardown` guards this API contract.

Sources: [GNOME Shell 45.10 — `StButton` extends `StBin`](https://github.com/GNOME/gnome-shell/blob/45.10/src/st/st-button.c#L92) and [`StBin` container removal](https://github.com/GNOME/gnome-shell/blob/45.10/src/st/st-bin.c#L73-L80).

GitHub Actions runs the tests on every push and pull request. The package job installs Gettext, uses `--zip-only` without installing GNOME Shell or a `zip` executable, builds and validates the extension archive, runs Shexli, and uploads it as the `french-republican-calendar-gnome` artifact. Pushing a tag named `v*` also attaches the archive to a GitHub release.

## Real Shell tests on Wayland

- Distinguish static checks, mocked tests (`npm test`) and validation in a real GNOME Shell.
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

Build the archive with `./scripts/package_extension.sh` or download the archive produced by GitHub Actions or a release. Installation and enabling change extension state and require the appropriate approval. Run the following commands **only in the approved test environment described above**, not as a host-shell reload procedure:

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
