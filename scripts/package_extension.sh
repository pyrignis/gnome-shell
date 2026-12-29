#!/bin/sh
set -eu

BUILD_ONLY=0
ZIP_ONLY=0
while [ "$#" -gt 0 ]; do
    case "$1" in
        --build-only) BUILD_ONLY=1 ;;
        --zip-only) ZIP_ONLY=1 ;;
        *)
            printf 'Usage: %s [--build-only] [--zip-only]\n' "$0" >&2
            exit 2
            ;;
    esac
    shift
done

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
EXTENSION_DIR="$ROOT/french-republican-calendar@pyrignis.github.io"
UUID=$(uv run --no-project python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["uuid"])' "$EXTENSION_DIR/metadata.json")
ARCHIVE="$ROOT/$UUID.zip"
GNOME_ARCHIVE="$ROOT/$UUID.shell-extension.zip"
STAGING=$(mktemp -d)
trap 'rm -rf "$STAGING"' EXIT INT TERM

[ "$(basename "$EXTENSION_DIR")" = "$UUID" ]
cp -a "$EXTENSION_DIR" "$STAGING/$UUID"
rm -rf "$STAGING/$UUID/screenshot.png"
rm -f "$ARCHIVE" "$GNOME_ARCHIVE"

if [ "$ZIP_ONLY" -eq 0 ] && command -v gnome-extensions >/dev/null 2>&1; then
    set --
    for file in "$STAGING/$UUID"/*; do
        [ -f "$file" ] || continue
        name=${file##*/}
        case "$name" in
            extension.js|metadata.json|stylesheet.css|stylesheet-dark.css|stylesheet-light.css|prefs.js) continue ;;
        esac
        set -- "$@" "--extra-source=$name"
    done
    gnome-extensions pack --force --out-dir "$ROOT" "$@" "$STAGING/$UUID"
    mv "$GNOME_ARCHIVE" "$ARCHIVE"
else
    rm -rf "$STAGING/$UUID/po"
    uv run --no-project python3 "$ROOT/scripts/zip_archive.py" "$STAGING/$UUID" "$ARCHIVE"
fi

if [ "$BUILD_ONLY" -eq 0 ]; then
    uv run --no-project python3 "$ROOT/scripts/validate_archive.py" "$ARCHIVE"
fi
printf '%s\n' "$ARCHIVE"
