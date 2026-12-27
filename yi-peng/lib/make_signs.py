# /// script
# dependencies = ["uharfbuzz", "fonttools"]
# ///
"""make_signs.py: Thai text -> correct letter outlines (vowels and tone marks in place) for kit.sign().

usage: uv run lib/make_signs.py [--font kanit|srisakdi] "ข้อความ" ["ข้อความ" ...]      adds them to lib/signs.json
srisakdi = old northern manuscript look (temples), kanit = modern shop signs. Both fonts are OFL.
"""
import json
import sys
from pathlib import Path
import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

L = Path(__file__).resolve().parent; a = sys.argv[1:]; face = 'kanit'
if a and a[0] == '--font': face, a = a[1], a[2:]
path = L/'fonts'/dict(kanit='Kanit-SemiBold.ttf', srisakdi='Srisakdi-Bold.ttf')[face]
tt = TTFont(path); gs, order, em = tt.getGlyphSet(), tt.getGlyphOrder(), tt['head'].unitsPerEm
font = hb.Font(hb.Face(hb.Blob.from_file_path(str(path))))


class Flat(BasePen):
    """curves become short straight lines."""
    def __init__(self, g): super().__init__(g); self.out = []
    def _moveTo(self, p): self.out.append([p])
    def _lineTo(self, p): self.out[-1].append(p)
    def _curveToOne(self, b, c, d):
        p = self.out[-1][-1]
        for i in range(1, 7):
            t = i/6; u = 1-t; self.out[-1].append(tuple(u**3*p[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*d[k] for k in (0, 1)))


f = L/'signs.json'; D = json.loads(f.read_text()) if f.exists() else {}
for text in a:
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf); x, C = 0, []
    for i, p in zip(buf.glyph_infos, buf.glyph_positions):
        pen = Flat(gs); gs[order[i.codepoint]].draw(pen)
        for c in pen.out:
            c = [((x+p.x_offset+q[0])/em, (p.y_offset+q[1])/em) for q in c]
            if len(c) > 1 and c[0] == c[-1]: c.pop()
            if len(c) > 2: C.append([[round(u, 4), round(v, 4)] for u, v in c])
        x += p.x_advance
    if any(i.codepoint == 0 for i in buf.glyph_infos): sys.exit(f'{text}: the font has no glyph for a letter in it')
    D[text] = dict(width=round(x/em, 4), font=face, contours=C); print(text, 'width', round(x/em, 2), 'outlines', len(C))
f.write_text(json.dumps(D, ensure_ascii=False))
