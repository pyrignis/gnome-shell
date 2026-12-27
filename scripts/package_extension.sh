#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
EXTENSION_DIR="$ROOT/FRC@jcdubacq.dubacq.fr"
UUID=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["uuid"])' "$EXTENSION_DIR/metadata.json")
ARCHIVE="$ROOT/$UUID.zip"
STAGING=$(mktemp -d)
trap 'rm -rf "$STAGING"' EXIT INT TERM

[ "$(basename "$EXTENSION_DIR")" = "$UUID" ]
cp -a "$EXTENSION_DIR" "$STAGING/$UUID"
rm -rf "$STAGING/$UUID/po" "$STAGING/$UUID/screenshot.png"
rm -f "$ARCHIVE"

if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions pack --force --out-dir "$ROOT" "$STAGING/$UUID"
else
    (cd "$STAGING/$UUID" && zip -q -r "$ARCHIVE" .)
fi

python3 "$ROOT/scripts/validate_archive.py" "$ARCHIVE"
printf '%s\n' "$ARCHIVE"
