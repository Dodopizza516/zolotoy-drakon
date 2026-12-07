"""Собирает netlify-deploy.zip: только файлы сайта (без docs и README)."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "netlify-deploy.zip"
INCLUDE_FILES = ["index.html"]
INCLUDE_DIRS = ["css", "js", "assets"]
SKIP_SUFFIXES = {".psd", ".zip", ".log"}


def main() -> None:
    if OUT.exists():
        OUT.unlink()

    count = 0
    with ZipFile(OUT, "w", ZIP_DEFLATED) as zf:
        for name in INCLUDE_FILES:
            path = ROOT / name
            if path.is_file():
                zf.write(path, name)
                count += 1
        for folder in INCLUDE_DIRS:
            for path in sorted((ROOT / folder).rglob("*")):
                if not path.is_file() or path.suffix.lower() in SKIP_SUFFIXES:
                    continue
                zf.write(path, path.relative_to(ROOT).as_posix())
                count += 1

    print(f"{OUT.name}: {count} files, {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
