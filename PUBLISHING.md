# Publishing on extensions.gnome.org

The extension uses the independent identity `french-republican-calendar@pyrignis.github.io` and the public name `French Republican Calendar (pyrignis)`. Do not reuse the upstream UUID or name when submitting this fork.

## Before submitting

1. Install the archive locally and test it in a real GNOME Shell session:

   ```sh
   ./scripts/package_extension.sh
   gnome-extensions install french-republican-calendar@pyrignis.github.io.zip --force
   gnome-extensions enable french-republican-calendar@pyrignis.github.io
   ```

   Restart GNOME Shell, then check the panel label, the menu, date navigation, lock/unlock, disable and re-enable. On Wayland, log out and back in after installation.

2. Keep `shell-version` limited to stable GNOME releases actually tested. Add newer versions only after testing them.

3. Run all checks:

   ```sh
   npm run check
   npm test
   ./scripts/package_extension.sh
   ```

4. Run the same static analyzer used by extensions.gnome.org reviewers:

   ```sh
   python3 -m venv /tmp/frc-shexli
   /tmp/frc-shexli/bin/pip install --upgrade shexli
   /tmp/frc-shexli/bin/shexli french-republican-calendar@pyrignis.github.io.zip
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
