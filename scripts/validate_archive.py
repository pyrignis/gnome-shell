import json
import sys
import zipfile
from pathlib import Path, PurePosixPath

archive_path = Path(sys.argv[1])

with zipfile.ZipFile(archive_path) as archive:
    names = set(archive.namelist())
    for name in names:
        path = PurePosixPath(name)
        if path.is_absolute() or '..' in path.parts:
            raise SystemExit(f'Unsafe archive path: {name}')
    metadata = json.loads(archive.read('metadata.json'))
    required = {
        'COPYING',
        'NOTICE',
        'extension.js',
        'icon.svg',
        f"locale/fr/LC_MESSAGES/{metadata['gettext-domain']}.mo",
        'metadata.json',
        'stylesheet.css',
    }
    missing = required - names
    if missing:
        raise SystemExit(f'Missing extension files: {sorted(missing)}')
    if any(name.startswith('po/') or name == 'screenshot.png' for name in names):
        raise SystemExit('Source translations and screenshots must not be packaged')
    if archive_path.name != f"{metadata['uuid']}.zip":
        raise SystemExit('Archive filename does not match the extension UUID')
    if metadata['uuid'] != metadata['gettext-domain']:
        raise SystemExit('The gettext domain must be unique to this extension')
    if 'version' in metadata:
        raise SystemExit('The submission version is managed by extensions.gnome.org')
    notice = archive.read('NOTICE').decode('utf-8')
    if 'Jean-Christophe Dubacq' not in notice or 'jcdubacq/gnome-shell' not in notice:
        raise SystemExit('Missing attribution to the original author')
    if b'export default class' not in archive.read('extension.js'):
        raise SystemExit('The packaged extension has no GNOME 45 default export')

print(f'Validated {archive_path} ({len(names)} entries)')
