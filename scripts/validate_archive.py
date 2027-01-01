import json
import sys
import zipfile
from pathlib import Path, PurePosixPath

archive_path = Path(sys.argv[1])

with zipfile.ZipFile(archive_path) as archive:
    list_names = archive.namelist()
    if len(list_names) != len(set(list_names)):
        raise SystemExit('Duplicate archive entries are not allowed')
    names = set(list_names)
    for name in names:
        path = PurePosixPath(name)
        if not name or path.is_absolute() or '..' in path.parts or '\\' in name:
            raise SystemExit(f'Unsafe archive path: {name}')
    if 'metadata.json' not in names:
        raise SystemExit('Missing extension file: metadata.json')
    metadata = json.loads(archive.read('metadata.json'))
    domain = metadata['gettext-domain']
    required = {
        'COPYING',
        'NOTICE',
        'calendar-arrow-left.svg',
        'calendar-arrow-right.svg',
        'calendar-arrow-single-left.svg',
        'calendar-arrow-single-right.svg',
        'extension.js',
        'icon.png',
        'icon.svg',
        f'locale/fr/LC_MESSAGES/{domain}.mo',
        'metadata.json',
        'stylesheet.css',
    }
    allowed_directories = {
        'locale/',
        'locale/fr/',
        'locale/fr/LC_MESSAGES/',
    }
    files = {name for name in names if not name.endswith('/')}
    directories = names - files
    missing = required - files
    unexpected = files - required
    unexpected_directories = directories - allowed_directories
    if missing:
        raise SystemExit(f'Missing extension files: {sorted(missing)}')
    if any(name.startswith('po/') or name == 'screenshot.png' for name in names):
        raise SystemExit('Source translations and screenshots must not be packaged')
    if unexpected:
        raise SystemExit(f'Unexpected extension files: {sorted(unexpected)}')
    if unexpected_directories:
        raise SystemExit(f'Unexpected archive directories: {sorted(unexpected_directories)}')
    if archive_path.name != f"{metadata['uuid']}.zip":
        raise SystemExit('Archive filename does not match the extension UUID')
    if metadata['uuid'] != domain:
        raise SystemExit('The gettext domain must be unique to this extension')
    if 'version' in metadata:
        raise SystemExit('The submission version is managed by extensions.gnome.org')
    notice = archive.read('NOTICE').decode('utf-8')
    if 'Jean-Christophe Dubacq' not in notice or 'jcdubacq/gnome-shell' not in notice:
        raise SystemExit('Missing attribution to the original author')
    if b'export default class' not in archive.read('extension.js'):
        raise SystemExit('The packaged extension has no GNOME 45 default export')

print(f'Validated {archive_path} ({len(names)} entries, {len(files)} files)')
