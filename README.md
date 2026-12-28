# French Republican Calendar (pyrignis)

This is an independent fork of **French Republican Calendar** by **Jean-Christophe Dubacq**, updated for GNOME Shell 45 and later. The original astronomical calculation method is retained.

- Fork and issue tracker: https://github.com/pyrignis/gnome-shell-french-republican-calendar
- Original source: https://github.com/jcdubacq/gnome-shell
- Original extension: https://extensions.gnome.org/extension/874/french-republican-calendar/
- UUID: `french-republican-calendar@pyrignis.github.io`

# French Revolutionary Calendar

<img align="right" src="french-republican-calendar@pyrignis.github.io/icon.png?raw=true" alt="French Revolutionary Calendar" />

This utility displays the current date of the [French Republican Calendar](http://en.wikipedia.org/wiki/French_Republican_Calendar) in the top panel using the [equinox rule](http://en.wikipedia.org/wiki/French_Republican_Calendar#Converting_from_the_Gregorian_Calendar).

It also displays (when clicked) details such as the name of the day and the aspect celebrated this day (often a plant or an instrument of labor).

![Version 8 in action](french-republican-calendar@pyrignis.github.io/screenshot.png?raw=true "Version 8 in action")


## Evolution of the extension :

 1. Integration with the real `datetime` box would be really great, but it may involve a lot of code redundancy (fragile) with the original code. The date would appear in the `datetime` button, and the extended info in the date and time panel (below the calendar).
 2. The astronomical computations routines come from [fourmilab](https://www.fourmilab.ch/documents/calendar/). There are plenty of other fun calendars there. The date could be also displayed in Hebrew, Mayan, Islamic or Persion version! So cool... (ongoing ; hebrew and islamic calendars already in).

## Bugs

~~When the date disappears (screen lock), the FRC does not. When the date reappears, the FRC is put to the left instead of to the right.~~ this is no more the case.

The text is not translated, but should it? This is, after all, the **French** Republican Calendar.

## Tests and packaging

- `npm run check` validates the JavaScript syntax.
- `npm test` loads the real `extension.js` with mocked GNOME Shell 45+ APIs. It checks the extension lifecycle, the original calendar calculations, historical dates, offset controls, metadata, and required runtime files.
- `./scripts/package_extension.sh` creates `french-republican-calendar@pyrignis.github.io.zip`. It uses the official `gnome-extensions pack` tool when available and validates the archive contents.

GitHub Actions runs the tests on every push and pull request. The package job installs the official GNOME Shell tools, builds the extension archive, runs Shexli, and uploads it as the `french-republican-calendar-gnome` artifact. Pushing a tag named `v*` also attaches the archive to a GitHub release.

## Installation

Download the archive produced by GitHub Actions or a release, then run:

```sh
gnome-extensions install french-republican-calendar@pyrignis.github.io.zip
gnome-extensions enable french-republican-calendar@pyrignis.github.io
```

Restart GNOME Shell after installation. On Wayland, log out and log back in if the extension is not detected immediately.

See [PUBLISHING.md](PUBLISHING.md) for the local test checklist, Shexli analysis and the extensions.gnome.org submission procedure.