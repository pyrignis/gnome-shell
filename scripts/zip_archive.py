"""Build a ZIP archive from a staged extension directory using only Python."""

from pathlib import Path
import sys
import zipfile


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(f"Usage: {sys.argv[0]} <source-directory> <archive.zip>")

    source = Path(sys.argv[1]).resolve()
    archive = Path(sys.argv[2])
    if not source.is_dir():
        raise SystemExit(f"Not a directory: {source}")

    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for path in sorted(source.rglob("*")):
            relative = path.relative_to(source).as_posix()
            if path.is_dir():
                bundle.write(path, f"{relative}/")
            elif path.is_file():
                bundle.write(path, relative)
            else:
                raise SystemExit(f"Unsupported archive entry: {path}")


if __name__ == "__main__":
    main()
