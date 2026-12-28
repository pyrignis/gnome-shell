# Development

## Prerequisites

### Node.js and npm

[Node.js 22](https://nodejs.org/) (with npm) is required for the JavaScript checks. This is the exact major version used by CI (see `node-version: 22` in [.github/workflows/ci.yml](.github/workflows/ci.yml)).

- `npm run check` validates the JavaScript syntax with `node --check`.
- `npm test` loads the real `extension.js` with mocked GNOME Shell 45+ APIs. It checks the extension lifecycle, the original calendar calculations, historical dates, offset controls, metadata, and required runtime files.

### uv

[uv](https://docs.astral.sh/uv/) is required for packaging and static analysis:

- `./scripts/package_extension.sh` uses `uv run --no-project python3` to read `metadata.json` and to run `scripts/validate_archive.py`.
- Shexli (the extensions.gnome.org static analyzer) is run with `uvx --from shexli shexli <archive>.zip`.

### GNOME tools, Gettext, and zip

The packaging script uses the official GNOME Shell tools when available, and falls back to `zip` otherwise. CI installs them on Ubuntu 24.04 with:

```sh
sudo apt-get install --yes gnome-shell gettext zip
```

- `gnome-shell` provides the `gnome-extensions` command (used by `gnome-extensions pack`).
- `gettext` provides `xgettext`, `msgmerge`, and `msgfmt` for translation catalogs.
- `zip` is the fallback archiver when `gnome-extensions` is not available.

On Fedora, the equivalent packages are `gnome-shell`, `gettext`, and `zip`.

## Tests and packaging

```sh
npm run check        # JavaScript syntax check
npm test             # Unit tests with mocked GNOME Shell APIs
./scripts/package_extension.sh   # Build and validate the .zip archive
```

`./scripts/package_extension.sh` creates `french-republican-calendar@pyrignis.github.io.zip`. It uses the official `gnome-extensions pack` tool when available and validates the archive contents with `scripts/validate_archive.py`.

GitHub Actions runs the tests on every push and pull request. The package job installs the official GNOME Shell tools, builds the extension archive, runs Shexli, and uploads it as the `french-republican-calendar-gnome` artifact. Pushing a tag named `v*` also attaches the archive to a GitHub release.

## Local installation for testing

Download the archive produced by GitHub Actions or a release, then run:

```sh
gnome-extensions install french-republican-calendar@pyrignis.github.io.zip
gnome-extensions enable french-republican-calendar@pyrignis.github.io
```

For changes to take effect in the host Shell on Wayland, log out and log back in after installation or code changes (see [Wayland troubleshooting](#wayland-troubleshooting) below).

See [PUBLISHING.md](PUBLISHING.md) for the extensions.gnome.org submission procedure.

## Wayland troubleshooting

### Why changes do not take effect after disable/enable

On Wayland, `gnome-extensions disable` followed by `gnome-extensions enable` does **not** reload the extension's ES modules. Once loaded, ES modules are cached by the GJS engine, and a disable/enable cycle does not clear this cache. Your code changes will not appear until the GNOME Shell process is fully restarted.

The following common workarounds **do not work** on Wayland:

- **D-Bus `ReloadExtension`**: Deprecated and returns `NOT_SUPPORTED` ("ReloadExtension is deprecated and does not work"). See `js/ui/extensionSystem.js` and `js/ui/shellDBus.js` in the [gnome-shell source](https://github.com/GNOME/gnome-shell).
- **`Eval` / Looking Glass**: Does not clear the ESM module cache. It must not be used as a reload hack.
- **`Meta.restart` / Alt+F2 `r`**: Not supported as an extension reload method on Wayland sessions.

For the current host Shell process, logging out and back in is the reliable fallback. A new nested test process is described below.

### Conditional lead: nested development session (not tested)

The [gjs.guide](https://gjs.guide/extensions/development/creating.html#testing-the-extension) documents a nested GNOME Shell session for development on GNOME 49+:

```sh
dbus-run-session gnome-shell --devkit --wayland
```

This is presented here as a **conditional lead only**, not as a tested solution:

- It requires the `mutter-devkit` package, which is **not installed** on the reference Fedora workstation used for this project.
- The gjs.guide warns that the nested instance is **not fully isolated** from the host session.
- It has **not been tested** with this extension. Validate prerequisites and obtain maintainer approval before relying on it.

References: [gjs.guide debugging](https://gjs.guide/extensions/development/debugging.html), [gjs.guide creating/testing](https://gjs.guide/extensions/development/creating.html#testing-the-extension), [gnome-shell `extensionSystem.js`](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/extensionSystem.js), [gnome-shell `shellDBus.js`](https://github.com/GNOME/gnome-shell/blob/51.2/js/ui/shellDBus.js).

### AppImage `LD_LIBRARY_PATH` breaking host GNOME commands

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
