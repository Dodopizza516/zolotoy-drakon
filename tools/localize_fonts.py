import os
import re
import sys
import urllib.request

src = sys.argv[1]
css = open(src, encoding="utf-8").read()

os.makedirs("assets/fonts", exist_ok=True)

blocks = re.findall(r"/\*\s*([a-z-]+)\s*\*/\s*@font-face\s*\{(.*?)\}", css, re.S)
print("blocks:", len(blocks))

header = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"}
out = ["/* Локальные копии Cormorant Garamond и Manrope (Google Fonts, OFL) */", ""]

for subset, body in blocks:
    family = re.search(r"font-family:\s*'([^']+)'", body).group(1)
    style = re.search(r"font-style:\s*(\w+)", body).group(1)
    weight = re.search(r"font-weight:\s*(\d+)", body).group(1)
    url = re.search(r"url\((https://[^)]+)\)", body).group(1)

    name = "%s-%s-%s-%s.woff2" % (family.lower().replace(" ", "-"), weight, style, subset)
    path = os.path.join("assets", "fonts", name)

    if not os.path.exists(path):
        req = urllib.request.Request(url, headers=header)
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = resp.read()
        with open(path, "wb") as fh:
            fh.write(data)
    size = os.path.getsize(path)
    if size < 1000:
        raise SystemExit("too small: %s (%d bytes)" % (path, size))
    print("%-58s %7d" % (name, size))

    out.append("/* %s */" % subset)
    out.append("@font-face {" + body.replace(url, "../assets/fonts/" + name) + "}")
    out.append("")

os.makedirs("css", exist_ok=True)
with open("css/fonts.css", "w", encoding="utf-8", newline="\n") as fh:
    fh.write("\n".join(out))

print("css/fonts.css:", os.path.getsize("css/fonts.css"), "bytes")
print("fonts total:", sum(os.path.getsize(os.path.join("assets/fonts", f))
                           for f in os.listdir("assets/fonts")))
