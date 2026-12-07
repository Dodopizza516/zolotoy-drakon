import os
import re
import sys
import zipfile

ROOT = os.getcwd()
OUT = "zolotoy-drakon-site-v4.zip"
INCLUDE = ["index.html", "README.txt", "css", "js", "assets"]
DOC = "docs/Курсовой_проект_Золотой_дракон_Тарасов_2026.docx"

files = []
for item in INCLUDE:
    if not os.path.exists(item):
        raise SystemExit("missing: " + item)
    if os.path.isfile(item):
        files.append(item)
        continue
    for base, dirs, names in os.walk(item):
        dirs.sort()
        for name in sorted(names):
            if name.startswith("."):
                continue
            files.append(os.path.join(base, name))

have = set(f.replace("\\", "/") for f in files)

html = open("index.html", encoding="utf-8").read()
refs = re.findall(r'(?:href|src)="([^"#:]+?)(?:\?[^"]*)?"', html)
missing = []
for ref in refs:
    ref = ref.strip()
    if not ref:
        continue
    if ref not in have and not os.path.exists(ref):
        missing.append(ref)

fonts_css = open("css/fonts.css", encoding="utf-8").read()
font_refs = re.findall(r"url\(\.\./assets/fonts/([^)]+)\)", fonts_css)
for name in font_refs:
    rel = "assets/fonts/" + name
    if rel not in have:
        missing.append(rel)

if missing:
    raise SystemExit("broken references: " + ", ".join(sorted(set(missing))))

if os.path.exists(OUT):
    os.remove(OUT)

if not os.path.exists(DOC):
    raise SystemExit("missing: " + DOC)

with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for path in files:
        zf.write(path, path.replace("\\", "/"))
    # Курсовой проект кладём в корень архива рядом с сайтом
    zf.write(DOC, os.path.basename(DOC))

size = os.path.getsize(OUT)
with zipfile.ZipFile(OUT) as zf:
    bad = zf.testzip()
    names = zf.namelist()

print("archive: %s (%.1f MB)" % (OUT, size / 1048576.0))
print("files: %d, images: %d, fonts: %d, broken: %s"
      % (len(names),
         len([n for n in names if n.endswith(".jpg")]),
         len([n for n in names if n.endswith(".woff2")]),
         bad or "none"))
