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

2. Keep `shell-version` limited to stable GNOME releases actually tested. Add newer versions only after testing them.

3. Run all checks:

   ```sh
   npm run check
   npm test
   ./scripts/package_extension.sh
   ```

4. Run the same static analyzer used by extensions.gnome.org reviewers, with [uv](https://docs.astral.sh/uv/) installed:

   ```sh
   uvx --from shexli shexli french-republican-calendar@pyrignis.github.io.zip
   ```

   Review every finding. Document any false positive when resubmitting.

5. Confirm that the archive contains `NOTICE` and `COPYING`, including attribution to Jean-Christophe Dubacq, and does not contain `po/`, screenshots, build scripts or other unnecessary files.

## Submit for review

1. Sign in to [extensions.gnome.org](https://extensions.gnome.org/) with the account that will maintain the listing.
2. Open the [extension upload page](https://extensions.gnome.org/upload/).
3. Upload `french-republican-calendar@pyrignis.github.io.zip` and accept the license and terms declarations.
4. Complete the listing with the unique name, description, repository URL, icon and screenshots requested by the site.
5. Submit the extension for human review and respond to reviewer comments with a new archive if needed.

The upload is intentionally manual: do not put extensions.gnome.org credentials in this repository or in GitHub Actions. GitHub Actions builds and validates the archive; it does not submit it to extensions.gnome.org.

After approval, extensions.gnome.org controls the public submission version. Upload a newly tested archive for each update rather than setting `version` manually in `metadata.json`.
