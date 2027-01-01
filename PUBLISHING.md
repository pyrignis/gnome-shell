# Publishing on extensions.gnome.org

The extension uses the independent identity `french-republican-calendar@pyrignis.github.io` and the public name `French Republican Calendar (pyrignis)`. Do not reuse the upstream UUID or name when submitting this fork.

## Before submitting

1. Build and install the archive locally, then test it in a real GNOME Shell session by following [DEVELOPMENT.md](DEVELOPMENT.md#real-shell-tests-on-wayland) and its [local installation instructions](DEVELOPMENT.md#local-installation-for-testing):

   ```sh
   ./scripts/package_extension.sh
   gnome-extensions install french-republican-calendar@pyrignis.github.io.zip --force
   gnome-extensions enable french-republican-calendar@pyrignis.github.io
   ```

   Run these commands only in the approved test environment. Before `--force`, back up the currently installed version outside `~/.local/share/gnome-shell/extensions/` and keep a restoration plan. Do not treat disable/enable as an ESM module reload.

   On Wayland, start a new nested process with `dbus-run-session gnome-shell --devkit --wayland` first, after approval and validation of `mutter-devkit` and isolation. This procedure has not been tested on the reference machine and the nested shell is not fully isolated. Do not routinely log out and back in; only consider it for an explicitly requested host-shell test, after saving work and obtaining approval.

   After installation, compare the installed code with the tested commit and confirm that the extension is enabled and `ACTIVE`. Check the panel label, the menu, date navigation, lock/unlock, and disable/re-enable. Clearly identify any experimental version and keep its restoration plan.

2. Keep `shell-version` limited to stable GNOME releases actually tested. Add newer versions only after testing them. Versions `45`–`51` are declared, each validated by a strict real-Shell run (45.10, 46.10, 47.10, 48.8, 49.10, 50.7, 51.2 — runs of 2027-01-01/02, issue #24).

3. Run all checks:

   ```sh
   npm run check
   npm test
   python3 -m unittest tests/test_shexli_gate.py
   ./scripts/package_extension.sh
   ```

   If translatable strings changed, first run `./scripts/update_translations.sh` and review the catalog diffs. The packaging step compiles the catalogs; compiled `.mo` files are not tracked in source.

4. Run the same static analyzer used by extensions.gnome.org reviewers, with [uv](https://docs.astral.sh/uv/) installed, then apply the reviewed CI gate:

   ```sh
   uvx --from shexli==0.2.1 shexli --format json french-republican-calendar@pyrignis.github.io.zip > /tmp/frc-shexli-report.json &&
   python3 scripts/shexli_gate.py /tmp/frc-shexli-report.json french-republican-calendar@pyrignis.github.io/metadata.json \
     --analyzer-version 0.2.1 --analyzer-exit-code 0
   ```

   The `&&` ensures that the analyzer invocation succeeded before passing exit code 0 to the gate. shexli 0.2.1 itself returns 0 after a completed analysis even when findings include errors, so its raw exit status is not a CI result. Review every finding and document any false positive when resubmitting.

   `scripts/shexli_baseline.json` records the current exceptions and their justifications:

   | Rule | Current justification |
   |---|---|
   | `EGO-L-002`, `EGO-L-005` | The analyzer does not model the `PanelMenu.Button` → `PopupMenu` → Clutter/GObject ownership chain that destroys child actors and releases references. Do not add duplicate manual destruction to satisfy the heuristic. |
   | `EGO-L-003` | GObject automatically disconnects the five button handlers and the Extension's indicator `destroy` handler when their actors are destroyed. The latter only clears the Extension-owned timeout. |
   | `EGO-M-004` | shexli 0.2.1 treats every major version greater than 50 as future. The narrow exception applies only to analyzer 0.2.1 and `shell-version` exactly equal to the declared list (currently `["45", "46", "47", "48", "49", "50", "51"]`), kept identical to `required_shell_versions` in the baseline. |

   The gate rejects unknown rules, additional findings or evidence, severity changes, analyzer version changes, invalid reports and every error other than the narrow `EGO-M-004` exception. A baseline entry is not a claim that its finding is fixed; remove stale entries when the underlying code is corrected.

5. Confirm that the archive contains `NOTICE` and `COPYING` (including attribution to Jean-Christophe Dubacq), `extension.js`, `metadata.json`, `stylesheet.css`, all four `calendar-arrow-*.svg` files, `icon.svg`, `icon.png`, and the compiled French locale catalog. It must exclude `po/`, screenshots, build scripts and other unexpected files. Inspect the archive listing before uploading it.

## Submit for review

1. Sign in to [extensions.gnome.org](https://extensions.gnome.org/) with the account that will maintain the listing.
2. Open the [extension upload page](https://extensions.gnome.org/upload/).
3. Upload `french-republican-calendar@pyrignis.github.io.zip` and accept the license and terms declarations.
4. Complete the listing with the unique name, description, repository URL, icon and screenshots requested by the site.
5. Submit the extension for human review and respond to reviewer comments with a new archive if needed.

The upload is intentionally manual: do not put extensions.gnome.org credentials in this repository or in GitHub Actions. GitHub Actions builds and validates the archive; it does not submit it to extensions.gnome.org.

After approval, extensions.gnome.org controls the public submission version. Upload a newly tested archive for each update rather than setting `version` manually in `metadata.json`.
