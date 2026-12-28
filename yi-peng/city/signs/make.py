"""The boards over the shops and the names of the streets, as two sheets of pictures.

  python3 -I city/signs/make.py OSM.json        needs typst and, for WebP, Pillow (uv run --with pillow)
  python3 -I city/signs/make.py --shops-only   rebuilds only the shop sheet and keeps the street index

shops.webp    64 boards of 3.2 x 0.8 m (8 columns, 8 rows) and below them 64 small ones of 0.9 x 1.4 m that stand out from a wall (16 columns, 4 rows)
streets.webp  a blue board of 1.2 x 0.35 m for every named street of the old town (8 columns)
signs.json    which word or street is at which place
Words say what a shop is, never whose. Typst sets the type, because Thai marks have to sit where they belong. Font: Kanit (OFL).
The sheet stays at 2048 x 1280: 64 long boards above 64 projecting boards, as game/houses-near.js expects."""
import json, os, subprocess, sys, tempfile
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); FONTS = os.path.join(ROOT, 'lib/fonts')
shops_only = sys.argv[1:] == ['--shops-only']
E = [] if shops_only else json.load(open(sys.argv[1]))['elements']
# Thai writes without spaces: "|" is where a narrow hanging board may break the word, a long board shows it whole.
WORDS = dict(
    specialtycoffee=('กาแฟ|พิเศษ', 'SPECIALTY COFFEE'), cafe=('คาเฟ่', 'CAFE'), brunch=('บรันช์', 'BRUNCH'), bakery=('เบเกอรี่', 'BAKERY'),
    bubbletea=('ชานม|ไข่มุก', 'BUBBLE TEA'), vegan=('ครัว|วีแกน', 'VEGAN KITCHEN'), khaosoi=('ข้าวซอย', 'KHAO SOI'), northern=('อาหาร|เหนือ', 'NORTHERN FOOD'),
    japanese=('อาหาร|ญี่ปุ่น', 'JAPANESE'), korean=('อาหาร|เกาหลี', 'KOREAN'), pizza=('พิซซ่า', 'PIZZA'), burger=('เบอร์เกอร์', 'BURGER'),
    icecream=('ไอศกรีม', 'ICE CREAM'), cowork=('พื้นที่|ทำงาน', 'CO-WORKING'), hostel=('โฮสเทล', 'HOSTEL'), boutiquehotel=('โรงแรม|บูทีค', 'BOUTIQUE HOTEL'),
    guesthouse=('เกสต์|เฮาส์', 'GUESTHOUSE'), yoga=('โยคะ', 'YOGA'), fitness=('ฟิตเนส', 'FITNESS'), massage=('นวด|แผนไทย', 'MASSAGE'),
    nails=('ทำเล็บ', 'NAILS'), barber=('ร้านตัดผม', 'BARBER'), clinic=('คลินิก', 'CLINIC'), dentist=('ทันตกรรม', 'DENTIST'),
    pharmacy=('ร้าน|ขายยา', 'PHARMACY'), optician=('แว่นตา', 'OPTICIAN'), phones=('ซ่อม|มือถือ', 'PHONES & REPAIR'), computer=('คอมพิวเตอร์', 'COMPUTER'),
    convenience=('ร้าน|สะดวกซื้อ', 'CONVENIENCE'), supermarket=('ซูเปอร์|มาร์เก็ต', 'SUPERMARKET'), clothes=('เสื้อผ้า', 'CLOTHES'), secondhand=('เสื้อผ้า|มือสอง', 'SECOND HAND'),
    crafts=('งานฝีมือ ของขวัญ', 'CRAFTS & GIFTS'), books=('ร้าน|หนังสือ', 'BOOKS'), flowers=('ร้าน|ดอกไม้', 'FLOWERS'), pets=('สัตว์เลี้ยง', 'PETS'),
    laundry=('ซัก อบ รีด', 'LAUNDRY'), scooters=('เช่า|สกูตเตอร์', 'SCOOTERS FOR RENT'), tours=('ทัวร์', 'TOURS'), bank=('ธนาคาร', 'BANK'),
    exchange=('แลกเงิน', 'EXCHANGE'), printshop=('พิมพ์งาน', 'PRINT SHOP'), language=('โรงเรียน|สอนภาษา', 'LANGUAGE SCHOOL'), gallery=('หอศิลป์', 'GALLERY'),
    # Safe older map words fill the fixed 64-board sheet while older saved shop data is still loadable.
    juice=('น้ำผลไม้', 'JUICE'), noodles=('ก๋วยเตี๋ยว', 'NOODLES'), beauty=('เสริมสวย', 'BEAUTY'), spa=('สปา', 'SPA'),
    restaurant=('ร้านอาหาร', 'RESTAURANT'), hotel=('โรงแรม', 'HOTEL'), coffee=('กาแฟสด', 'COFFEE'), minimart=('มินิมาร์ท', 'MINI MART'),
    thaifood=('อาหารไทย', 'THAI FOOD'), breakfast=('อาหารเช้า', 'BREAKFAST'), haircut=('ตัดผม', 'HAIRCUT'), glasses=('แว่นตา', 'GLASSES'),
    motorbikes=('เช่ามอเตอร์ไซค์', 'MOTORBIKE RENTAL'), gifts=('ของฝาก', 'GIFTS'), copies=('ถ่ายเอกสาร', 'COPY & PRINT'), sushi=('ซูชิ', 'SUSHI'),
    tailor=('ตัดเสื้อ', 'TAILOR'), fruit=('ผลไม้', 'FRUIT'), grocery=('ร้านชำ', 'GROCERY'), market=('ตลาดสด', 'MARKET'))
assert len(WORDS) == 64, len(WORDS)
ROUND = ['cafe', 'icecream', 'nails', 'barber', 'flowers']
# style, background, Thai, English, border. These are the five families used in 2026: light on dark, dark on oak,
# a thin neon-like line, enamel, and a softly rounded hanging sign.
LOOK = [('dark', '#202628', '#f6f0df', '#d8c7a2', '#917b58'), ('oak', '#d2a064', '#2d1d14', '#4b2f20', '#6d482e'),
        ('neon', '#17262a', '#9df4d1', '#f1b2dc', '#63d7b6'), ('enamel', '#f3f0df', '#164d46', '#874036', '#174e48'),
        ('round', '#6d342c', '#fff1d5', '#ffd795', '#e9bd78')]
FIXED = dict(pharmacy=3, clinic=3, dentist=3, bank=3, vegan=1, market=3, gallery=0, specialtycoffee=0,
             cafe=2, cowork=2, massage=1, spa=1, convenience=3, boutiquehotel=1, yoga=2, nails=4, barber=4)
def look(i, w): return LOOK[FIXED.get(w, (i * 7 + 2) % len(LOOK))]
esc = lambda s: s.replace('&', '\\&').replace('#', '\\#')
# Kanit is 1.5 times as high as its size, from the top of a tone mark to the foot of a lower vowel; capital letters are .7 of it.
capital = lambda size, c, text: f'text(font: "Kanit", size: {size:.1f}pt, fill: rgb("{c}"), top-edge: "cap-height", bottom-edge: "baseline")[{esc(text)}]'
def shell(style, bg, edge, W, H, content, hanging=False):
    radius = f'{min(W, H) * .46:.1f}pt' if style == 'round' and hanging else ('8pt' if style in ('round', 'enamel') else '2pt')
    thick = '1.4pt' if style == 'neon' else ('3pt' if style == 'enamel' else '2pt')
    paint = f'gradient.linear(rgb("{bg}"), rgb("#b97d43"), angle: 90deg)' if style == 'oak' else f'rgb("{bg}")'
    return f'box(width: {W}pt, height: {H}pt, fill: {paint}, stroke: (paint: rgb("{edge}"), thickness: {thick}), radius: {radius}, align(center + horizon, {content}))'
def board(i, w, W, H):
    th, en = WORDS[w]; th = th.replace('|', ''); style, bg, a, b, edge = look(i, w); size = min(H * .42, W * 1.38 / max(5, len(th))); small = min(H * .22, W * 1.22 / max(6, len(en)))
    content = f'stack(spacing: {H*.015:.1f}pt, text(font: "Kanit", size: {size:.1f}pt, fill: rgb("{a}"))[{esc(th)}], {capital(small, b, en)})'
    return shell(style, bg, edge, W, H, content)
def blade(i, w, W, H):
    th, en = WORDS[w]; style, bg, a, b, edge = look(i + 4, w); upper, lower = th.replace('|', ' ').split(' '), en.replace(' & ', ' &~').split(' ')
    size = min(W * 1.45 / max(3.6, max(map(len, upper))), H * .30); small = min(W * 1.35 / max(5, max(map(len, lower))), H * .11)
    high = lambda: len(upper) * size * 1.5 + len(lower) * small * .7 + (len(upper) + len(lower) - 1) * H * .035
    while high() > H * .90: size *= .96; small *= .96
    parts = [f'text(font: "Kanit", size: {size:.1f}pt, fill: rgb("{a}"))[{esc(p)}]' for p in upper] + [capital(small, b, p) for p in lower]
    if w in ROUND:
        # A real circular mesh samples this square crop. The grey outside the disc is never drawn.
        circle_size, circle_small = min(28, 145 / max(map(len, upper))), min(20, 100 / max(map(len, lower)))
        circle_parts = [f'text(font: "Kanit", size: {circle_size:.1f}pt, fill: rgb("#fff1d5"))[{esc(p)}]' for p in upper] + [capital(circle_small, '#ffd795', p) for p in lower]
        disc = f'box(width: 112pt, height: 112pt, fill: rgb("#6d342c"), stroke: (paint: rgb("#e9bd78"), thickness: 2pt), radius: 56pt, align(center + horizon, stack(spacing: 2pt, {", ".join(circle_parts)})))'
        return f'box(width: {W}pt, height: {H}pt, fill: rgb("#6b665e"), align(center + horizon, {disc}))'
    return shell(style, bg, edge, W, H, f'stack(spacing: {H*.035:.1f}pt, {", ".join(parts)})', True)
def run(name, W, H, cells):
    body = '\n'.join(f'#place(top + left, dx: {x}pt, dy: {y}pt, {c})' for x, y, c in cells)
    with tempfile.TemporaryDirectory(dir=HERE, prefix='.cm-signs-') as temp:
        src, png = os.path.join(temp, name + '.typ'), os.path.join(temp, name + '.png')
        open(src, 'w').write(f'#set page(width: {W}pt, height: {H}pt, margin: 0pt, fill: rgb("#6b665e"))\n#set text(lang: "th", top-edge: "ascender", bottom-edge: "descender")\n{body}\n')
        subprocess.run(['typst', 'compile', '--font-path', FONTS, '--ppi', '72', src, png], check=True)
        im = Image.open(png).convert('RGB'); assert im.size == (W, H), im.size
        im.save(os.path.join(HERE, name + '.webp'), quality=88, method=6)
    print(name, im.size, os.path.getsize(os.path.join(HERE, name + '.webp')))
words = list(WORDS)
run('shops', 2048, 1280, [((i % 8) * 256 + 2, (i // 8) * 64 + 2, board(i, w, 252, 60)) for i, w in enumerate(words)] + [((i % 16) * 128 + 2, 512 + (i // 16) * 192 + 2, blade(i, w, 119, 188)) for i, w in enumerate(words)])
if shops_only:
    old = json.load(open(os.path.join(HERE, 'signs.json')))
    json.dump(dict(shops=words, round=ROUND, streets=old['streets'], rows=old['rows']), open(os.path.join(HERE, 'signs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    raise SystemExit

# ---------- the streets
city = json.load(open(os.path.join(ROOT, 'city/city.json'))); english = {}
for e in E:
    t = e.get('tags') or {}
    if 'highway' in t and t.get('name'): english.setdefault(t['name'], t.get('name:en', ''))
names = sorted({r['n'] for r in city['roads'] if r['n'] and any(abs(x) < 985 and abs(z) < 965 for x, z in r['p'])})
def plate(n, W, H):
    en = english.get(n, ''); size = min(H * .42, W * 1.42 / max(6, len(n)))
    second = f', text(font: "Kanit", size: {min(H*.22, W*1.45/max(8,len(en))):.1f}pt, fill: white, top-edge: "cap-height", bottom-edge: "baseline")[{esc(en)}]' if en and all(ord(c) < 128 for c in en) else ''
    return f'box(width: {W}pt, height: {H}pt, fill: rgb("#123f86"), stroke: (paint: white, thickness: 2pt), radius: 4pt, align(center + horizon, stack(spacing: {H*.03:.1f}pt, text(font: "Kanit", size: {size:.1f}pt, fill: white)[{esc(n)}]{second})))'
rows = -(-len(names) // 8)
run('streets', 1536, rows * 56, [((i % 8) * 192 + 2, (i // 8) * 56 + 2, plate(n, 188, 52)) for i, n in enumerate(names)])
json.dump(dict(shops=words, round=ROUND, streets=names, rows=rows), open(os.path.join(HERE, 'signs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
