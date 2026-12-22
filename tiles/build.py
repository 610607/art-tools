"""拼成单文件页面 out/index.html：python3 tiles/build.py"""
import base64
import json
from pathlib import Path

R = Path(__file__).resolve().parent
code = "\n".join((R / n).read_text().split("\nif (typeof module")[0] for n in ("format.js", "gen.js", "render.js"))
tables = {n: json.loads((R / f"{n}.json").read_text()) for n in ("terrains", "fences", "objects", "plots", "regions")}
tables["at"] = json.loads((R / "atlas.json").read_text())
page = (R / "page.html").read_text()
for key, value in {"/*CODE*/": code, "/*SET*/": json.dumps(tables, ensure_ascii=False, separators=(",", ":")),
                   "/*ATLAS*/": "data:image/png;base64," + base64.b64encode((R / "atlas.png").read_bytes()).decode()}.items():
    page = page.replace(key, value)
(R / "out").mkdir(exist_ok=True)
(R / "out" / "index.html").write_text(page)
print(f"out/index.html {len(page) // 1000} KB")
