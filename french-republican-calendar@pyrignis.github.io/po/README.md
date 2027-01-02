# Translation catalogs

The gettext strings used by `extension.js` involve Pango markup that
translators MUST preserve in `msgstr`:

- 2 msgids embed markup directly: `In <b>{1}</b> days` and
  `<b>{1}</b> days ago` (`{1}` is replaced at runtime with the day count).
- 5 more calls concatenate markup around the translated string in code:
  `'<b>' + _("Today") + '</b>'` (same pattern for `Tomorrow`, `Yesterday`,
  `Julian day`, `ISO-8601 date`).

That is 7 gettext calls with Pango markup in `_setDate()` (extension.js).

`msgfmt --check` validates PO syntax only — it does NOT validate Pango
markup. A translation that drops or breaks `<b>...</b>` or the `{1}`
placeholder still passes `msgfmt --check` but renders incorrectly in
GNOME Shell. Keep every markup tag and placeholder intact.

`messages.pot` is regenerated from scratch by
`../scripts/update_translations.sh` (xgettext), so durable translator
notes live in this file rather than in the .pot header; `fr.po` comments
survive `msgmerge --update`.
