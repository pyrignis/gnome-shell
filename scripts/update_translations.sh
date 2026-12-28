#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
EXTENSION_DIR="$ROOT/french-republican-calendar@pyrignis.github.io"

cd "$EXTENSION_DIR"
if [ ! -d po ]; then
    echo "Translation source directory not found: $EXTENSION_DIR/po" >&2
    exit 1
fi

# Refresh the template and existing catalogs without installing or packaging
# the extension. package_extension.sh compiles the catalogs during packaging.
find . -name '*.js' -print0 | xargs -0 xgettext --from-code=UTF-8 -k_ -kN_ -o po/messages.pot
for catalog in po/*.po; do
    [ -f "$catalog" ] || continue
    msgmerge --quiet --no-fuzzy-matching --update --backup=none "$catalog" po/messages.pot
done
