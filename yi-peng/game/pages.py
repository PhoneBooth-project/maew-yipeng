"""The game as plain files, for any web space: python3 pages.py <folder>. No server is needed, so nobody else can be met there."""
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

from serve import ALLOWED, ROOT, start_files

SITE = "https://maew-yipeng.pages.dev/"
# The picture of a shared link, 1200 x 630, in docs/media of the public repository. A new picture gets a new name: Facebook, LINE and X keep
# the old one under its address.
SHARE = "share-play.jpg"
SHOWN = "แหมวน้อยกอดโคมสว่างหน้าประตูท่าแพ ยายสายยกมือถือถ่าย ยายศรีโบกพัด ข้างรถแดง"
RULES = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; img-src 'self' data: blob:; "
         "style-src 'self' 'unsafe-inline'; connect-src 'self' blob:")


def head(page):
    """What only the public page needs: rules for the browser, words for a shared link, and the mark that there is no game server."""
    title = re.search(r"<h1>(.*?)</h1>", page).group(1)
    words = "เดินเล่นเชียงใหม่คืนลอยโคม ขับรถแดงเอง ขึ้นตุ๊กตุ๊กโคมลอย หาโคมสามสิบดวง เล่นในเบราว์เซอร์ได้เลย"
    more = f"""<title>{title}</title>
  <meta http-equiv="Content-Security-Policy" content="{RULES}">
  <meta name="description" content="{words}">
  <meta property="og:title" content="{title}"><meta property="og:description" content="{words}">
  <meta property="og:type" content="website"><meta property="og:url" content="{SITE}play/">
  <meta property="og:site_name" content="{title}"><meta property="og:locale" content="th_TH">
  <meta property="og:image" content="{SITE}media/{SHARE}"><meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{SHOWN}">
  <meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{SITE}media/{SHARE}">
  """
    page = page.replace('<html lang="th">', '<html lang="th" data-alone>').replace('<link rel="icon" href="data:,">', '<link rel="icon" href="./game/icon.png">')
    return page.replace('<link rel="manifest"', more + '<link rel="manifest"', 1)


def main(out):
    out.mkdir(parents=True)
    for name in sorted(ALLOWED - {"game/index.html", "game/bundle.js"}):
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, out / name)
    game = ROOT / "game"
    subprocess.run(["bun", "build", "main.js", "--target=browser", "--minify", "--outfile", str(out.resolve() / "game/bundle.js")], cwd=game, check=True,
                   env={**os.environ, "NODE_PATH": str(game / "node_modules")}, stdout=subprocess.DEVNULL)
    # Whoever copies the folder gets the notices with it.
    for name in ("city/NOTICE.md", "city/LICENSE", "lib/fonts/OFL.txt"):
        shutil.copyfile(ROOT / name, out / name)
    (out / "licences.txt").write_text("\n\n".join(f"{name}\n\n{(game / 'node_modules' / name / 'LICENSE').read_text()}" for name in ("three", "three-mesh-bvh")))
    (out / "game/files.json").write_text(json.dumps(start_files()))
    (out / "game/online.json").write_text('{"ready": false}')
    (out / "index.html").write_text(head((game / "index.html").read_text()))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
