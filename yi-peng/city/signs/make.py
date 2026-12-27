"""The boards over the shops and the names of the streets, as two sheets of pictures.

  python3 -I city/signs/make.py OSM.json        needs typst and, for WebP, Pillow (uv run --with pillow)

shops.webp    64 boards of 3.2 x 0.8 m (8 columns, 8 rows) and below them 64 small ones of 0.9 x 1.4 m that stand out from a wall (16 columns, 4 rows)
streets.webp  a blue board of 1.2 x 0.35 m for every named street of the old town (8 columns)
signs.json    which word or street is at which place
Words say what a shop is, never whose. Typst sets the type, because Thai marks have to sit where they belong. Font: Kanit (OFL)."""
import json, os, subprocess, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); FONTS = os.path.join(ROOT, 'lib/fonts')
E = json.load(open(sys.argv[1]))['elements']
WORDS = dict(thaifood=('อาหารตามสั่ง', 'THAI FOOD'), guesthouse=('เกสต์เฮาส์', 'GUESTHOUSE'), coffee=('กาแฟสด', 'COFFEE'), hotel=('โรงแรม', 'HOTEL'), massage=('นวดแผนไทย', 'THAI MASSAGE'), hostel=('โฮสเทล', 'HOSTEL'), laundry=('ซัก อบ รีด', 'LAUNDRY'),
    minimart=('มินิมาร์ท', 'MINI MART'), restaurant=('ร้านอาหาร', 'RESTAURANT'), tours=('ทัวร์ ตั๋วรถ', 'TOURS & TICKETS'), haircut=('ตัดผม', 'BARBER'), beauty=('เสริมสวย', 'BEAUTY SALON'), clothes=('เสื้อผ้า', 'CLOTHES'), pharmacy=('ร้านขายยา', 'PHARMACY'),
    pizza=('พิซซ่า พาสต้า', 'PIZZA & PASTA'), motorbikes=('เช่ามอเตอร์ไซค์', 'MOTORBIKE FOR RENT'), tattoo=('สักลาย', 'TATTOO'), clinic=('คลินิก', 'CLINIC'), exchange=('แลกเงิน', 'EXCHANGE'), bicycles=('เช่าจักรยาน', 'BICYCLES'), dentist=('ทันตกรรม', 'DENTAL CLINIC'), gifts=('ของฝาก', 'SOUVENIRS'),
    bakery=('เบเกอรี่', 'BAKERY'), silver=('เครื่องเงิน', 'SILVER'), fitness=('ฟิตเนส', 'FITNESS'), burger=('เบอร์เกอร์', 'BURGERS'), tailor=('ตัดสูท', 'TAILOR'), vegan=('อาหารเจ', 'VEGAN'), cars=('รถเช่า', 'CAR RENTAL'), bank=('ธนาคาร', 'BANK'), grocery=('ร้านชำ', 'GROCERY'), phones=('ซ่อมมือถือ', 'PHONES'),
    sushi=('ซูชิ', 'SUSHI'), cooking=('สอนทำอาหาร', 'COOKING CLASS'), gallery=('แกลเลอรี', 'GALLERY'), breakfast=('อาหารเช้า', 'BREAKFAST'), noodles=('ก๋วยเตี๋ยว', 'NOODLES'), icecream=('ไอศกรีม', 'ICE CREAM'), post=('ไปรษณีย์', 'POST OFFICE'), indian=('อาหารอินเดีย', 'INDIAN FOOD'),
    glasses=('แว่นตา', 'OPTICIAN'), kindergarten=('อนุบาล', 'KINDERGARTEN'), books=('หนังสือมือสอง', 'USED BOOKS'), museum=('พิพิธภัณฑ์', 'MUSEUM'), hardware=('วัสดุก่อสร้าง', 'HARDWARE'), juice=('น้ำผลไม้ปั่น', 'FRUIT SHAKES'), market=('ตลาดสด', 'FRESH MARKET'), computer=('คอมพิวเตอร์', 'COMPUTER'),
    garage=('ซ่อมรถ', 'GARAGE'), language=('สอนภาษา', 'LANGUAGE SCHOOL'), copies=('ถ่ายเอกสาร', 'COPY & PRINT'), photo=('ถ่ายรูปด่วน', 'PHOTO'), internet=('อินเทอร์เน็ต', 'INTERNET'), grill=('ปิ้งย่าง', 'GRILL'), fruit=('ผลไม้', 'FRUIT'), furniture=('เฟอร์นิเจอร์', 'FURNITURE'), police=('ตำรวจ', 'POLICE'),
    khaosoi=('ข้าวซอย', 'KHAO SOI'), chickenrice=('ข้าวมันไก่', 'CHICKEN RICE'), somtam=('ส้มตำ ไก่ย่าง', 'PAPAYA SALAD'), spa=('สปา', 'SPA'), muaythai=('มวยไทย', 'THAI BOXING'), flowers=('ดอกไม้', 'FLOWERS'), pottery=('เซรามิก', 'POTTERY'))
assert len(WORDS) == 64, len(WORDS)
# background, Thai, English: painted tin, light boxes, teak
LOOK = [('#f4f1e8', '#b3201c', '#24427a'), ('#c8261f', '#ffffff', '#ffe27a'), ('#1d5b3c', '#ffffff', '#f3e3a1'), ('#f6c62e', '#a3151a', '#1f2d57'), ('#234a86', '#ffffff', '#ffe9a6'), ('#5b3a22', '#f3dfb4', '#e8c98a'), ('#fbfbf7', '#1c6b46', '#555555'), ('#2a2a2c', '#f5e7c8', '#d9b56a'), ('#ece0c4', '#5a3218', '#8a5a2c'), ('#ffffff', '#d2452b', '#d2452b')]
FIXED = dict(pharmacy=6, clinic=6, dentist=6, police=4, post=1, bank=4, vegan=3, market=1, museum=5, gallery=7, coffee=7, massage=5, spa=5, tattoo=7, minimart=9)
def look(i, w): return LOOK[FIXED.get(w, (i * 7 + 3) % len(LOOK))]
esc = lambda s: s.replace('&', '\\&').replace('#', '\\#')
# Kanit is 1.5 times as high as its size, from the top of a tone mark to the foot of a lower vowel; capital letters are .7 of it.
capital = lambda size, c, text: f'text(font: "Kanit", size: {size:.1f}pt, fill: rgb("{c}"), top-edge: "cap-height", bottom-edge: "baseline")[{esc(text)}]'
def board(i, w, W, H):
    th, en = WORDS[w]; bg, a, b = look(i, w); size = min(H * .44, W * 1.45 / max(5, len(th))); small = min(H * .22, W * 1.2 / max(6, len(en)))
    return f'box(width: {W}pt, height: {H}pt, fill: rgb("{bg}"), stroke: (paint: rgb("{b}"), thickness: 2pt), align(center + horizon, stack(spacing: {H*.02:.1f}pt, text(font: "Kanit", size: {size:.1f}pt, fill: rgb("{a}"))[{esc(th)}], {capital(small, b, en)})))'
def blade(i, w, W, H):
    th, en = WORDS[w]; bg, a, b = look(i + 4, w); upper, lower = th.split(' '), en.replace(' & ', ' &~').split(' ')
    size = min(W * 1.45 / max(3.6, max(map(len, upper))), H * .30); small = min(W * 1.35 / max(5, max(map(len, lower))), H * .11)
    high = lambda: len(upper) * size * 1.5 + len(lower) * small * .7 + (len(upper) + len(lower) - 1) * H * .035
    while high() > H * .90: size *= .96; small *= .96
    parts = [f'text(font: "Kanit", size: {size:.1f}pt, fill: rgb("{a}"))[{esc(p)}]' for p in upper] + [capital(small, b, p) for p in lower]
    return f'box(width: {W}pt, height: {H}pt, fill: rgb("{bg}"), stroke: (paint: rgb("{b}"), thickness: 2pt), align(center + horizon, stack(spacing: {H*.035:.1f}pt, {", ".join(parts)})))'
def run(name, W, H, cells):
    body = '\n'.join(f'#place(top + left, dx: {x}pt, dy: {y}pt, {c})' for x, y, c in cells)
    src = os.path.join('/tmp', name + '.typ'); open(src, 'w').write(f'#set page(width: {W}pt, height: {H}pt, margin: 0pt, fill: rgb("#6b665e"))\n#set text(lang: "th", top-edge: "ascender", bottom-edge: "descender")\n{body}\n')
    subprocess.run(['typst', 'compile', '--font-path', FONTS, '--ppi', '72', src, os.path.join('/tmp', name + '.png')], check=True)
    im = Image.open(os.path.join('/tmp', name + '.png')).convert('RGB'); assert im.size == (W, H), im.size
    im.save(os.path.join(HERE, name + '.webp'), quality=88, method=6); print(name, im.size, os.path.getsize(os.path.join(HERE, name + '.webp')))
words = list(WORDS)
run('shops', 2048, 1280, [((i % 8) * 256 + 2, (i // 8) * 64 + 2, board(i, w, 252, 60)) for i, w in enumerate(words)] + [((i % 16) * 128 + 2, 512 + (i // 16) * 192 + 2, blade(i, w, 119, 188)) for i, w in enumerate(words)])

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
json.dump(dict(shops=words, streets=names, rows=rows), open(os.path.join(HERE, 'signs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
