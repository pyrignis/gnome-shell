import json
import sys
import zipfile
from pathlib import Path, PurePosixPath

archive_path = Path(sys.argv[1])
required = {
    'COPYING',
    'extension.js',
    'icon.svg',
    'locale/fr/LC_MESSAGES/FRC.mo',
    'metadata.json',
    'stylesheet.css',
}

with zipfile.ZipFile(archive_path) as archive:
    names = set(archive.namelist())
    for name in names:
        path = PurePosixPath(name)
        if path.is_absolute() or '..' in path.parts:
            raise SystemExit(f'Unsafe archive path: {name}')
    missing = required - names
    if missing:
        raise SystemExit(f'Missing extension files: {sorted(missing)}')
    if any(name.startswith('po/') or name == 'screenshot.png' for name in names):
        raise SystemExit('Source translations and screenshots must not be packaged')
    metadata = json.loads(archive.read('metadata.json'))
    if archive_path.name != f"{metadata['uuid']}.zip":
        raise SystemExit('Archive filename does not match the extension UUID')
    if b'export default class' not in archive.read('extension.js'):
        raise SystemExit('The packaged extension has no GNOME 45 default export')

print(f'Validated {archive_path} ({len(names)} entries)')
