# Development

## Tests and packaging

- `npm run check` validates the JavaScript syntax.
- `npm test` loads the real `extension.js` with mocked GNOME Shell 45+ APIs. It checks the extension lifecycle, the original calendar calculations, historical dates, offset controls, metadata, and required runtime files.
- `./scripts/package_extension.sh` creates `french-republican-calendar@pyrignis.github.io.zip`. It uses the official `gnome-extensions pack` tool when available and validates the archive contents.

GitHub Actions runs the tests on every push and pull request. The package job installs the official GNOME Shell tools, builds the extension archive, runs Shexli, and uploads it as the `french-republican-calendar-gnome` artifact. Pushing a tag named `v*` also attaches the archive to a GitHub release.

## Local installation for testing

Download the archive produced by GitHub Actions or a release, then run:

```sh
gnome-extensions install french-republican-calendar@pyrignis.github.io.zip
gnome-extensions enable french-republican-calendar@pyrignis.github.io
```

Restart GNOME Shell after installation. On Wayland, log out and log back in if the extension is not detected immediately.

See [PUBLISHING.md](PUBLISHING.md) for the extensions.gnome.org submission procedure.
