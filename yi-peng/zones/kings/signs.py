"""The words that stand on the hall and on the pedestal, as outlines with vowels and tone marks in their right places -> signs.json

  uv run --quiet --no-project --with uharfbuzz --with fonttools --with shapely python signs.py <Sarabun-Medium.ttf>

Font: Sarabun, SIL Open Font License 1.1 (copyright 2019 the Sarabun Project Authors). Spelling checked on photographs of the place."""
import json, sys
from pathlib import Path
import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from shapely.geometry import LinearRing
WORDS = {'ศาลากลางจังหวัดเชียงใหม่': .010, 'พญางำเมือง': .012, 'พญามังราย': .012, 'พญาร่วง': .012, '(เม็งราย)': .030, '(พ่อขุนรามคำแหงมหาราช)': .030, 'พระบรมราชานุสาวรีย์สามกษัตริย์': .020}
path = sys.argv[1]; tt = TTFont(path); gs, order, em = tt.getGlyphSet(), tt.getGlyphOrder(), tt['head'].unitsPerEm; font = hb.Font(hb.Face(hb.Blob.from_file_path(path)))


class Flat(BasePen):
    def __init__(self, g): super().__init__(g); self.out = []
    def _moveTo(self, p): self.out.append([p])
    def _lineTo(self, p): self.out[-1].append(p)
    def _curveToOne(self, b, c, d): p = self.out[-1][-1]; self.out[-1] += [tuple((1-t)**3*p[k]+3*(1-t)**2*t*b[k]+3*(1-t)*t*t*c[k]+t**3*d[k] for k in (0, 1)) for t in (.25, .5, .75, 1)]


D = {}
for text, tol in WORDS.items():
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf); x, C = 0, []
    if any(i.codepoint == 0 for i in buf.glyph_infos): sys.exit(text+': a letter is missing in the font')
    for i, p in zip(buf.glyph_infos, buf.glyph_positions):
        pen = Flat(gs); gs[order[i.codepoint]].draw(pen)
        for c in pen.out:
            c = [((x+p.x_offset+a)/em, (p.y_offset+b)/em) for a, b in c]
            if len(c) > 3: q = list(LinearRing(c).simplify(tol).coords)[:-1]; len(q) > 2 and C.append([[round(a, 4), round(b, 4)] for a, b in q])
        x += p.x_advance
    D[text] = dict(width=round(x/em, 4), font='sarabun-medium', contours=C); print(text, round(x/em, 2), 'em wide,', len(C), 'outlines,', sum(map(len, C)), 'points')
(Path(__file__).resolve().parent/'signs.json').write_text(json.dumps(D, ensure_ascii=False))
