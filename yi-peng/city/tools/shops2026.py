#!/usr/bin/env python3
"""Merge the supplied December 2026 snapshots, without fetching any data.

Run from any directory: python3 city/tools/shops2026.py
Needs Python's standard library and Bun (the existing game's geometry is reused).
Names are used only in memory for classification/deduplication, never on boards.
The first-run baseline is preserved in city/shops-2026/before.json. Re-runs are stable.
"""
import argparse
import collections
import difflib
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import unicodedata

from citydata import flat

ROOT = Path(__file__).resolve().parents[2]
MIN_CONFIDENCE, DEDUP_METRES, FRONT_METRES = .55, 30, 14
CANONICAL = 'specialtycoffee cafe brunch bakery bubbletea juice vegan khaosoi noodles northern japanese korean pizza burger icecream cowork hostel boutiquehotel guesthouse hotel yoga fitness massage spa nails beauty barber clinic dentist pharmacy optician phones computer convenience supermarket clothes secondhand crafts books flowers pets laundry scooters tours bank exchange printshop language gallery restaurant thaifood'.split()

# Conservative category rules. A business's name can refine a supported category,
# but cannot turn an unrelated/unknown category into a shop.
GROUPS = {
    'coffee': 'coffee_shop', 'cafe': 'cafe animal_cafe tea_room',
    'brunch': 'breakfast_and_brunch_restaurant pancake_house',
    'bakery': 'bakery bagel_shop donut_shop cupcake_shop',
    'bubbletea': 'bubble_tea_shop', 'juice': 'smoothie_juice_bar',
    'vegan': 'vegan_restaurant', 'noodles': 'ramen_restaurant soup_restaurant noodle_restaurant',
    'japanese': 'japanese_restaurant sushi_restaurant', 'korean': 'korean_restaurant',
    'pizza': 'pizza_restaurant', 'burger': 'burger_restaurant',
    'icecream': 'ice_cream_shop frozen_yogurt_shop shaved_ice_shop',
    'cowork': 'coworking_space', 'hostel': 'hostel',
    'hotel': 'hotel motel resort', 'guesthouse': 'guest_house bed_and_breakfast inn lodge lodging service_apartment holiday_rental_home',
    'yoga': 'yoga_studio', 'fitness': 'gym fitness_trainer sport_or_fitness_facility pilates_studio',
    'massage': 'massage_therapy reflexology', 'spa': 'spa health_spa day_spa',
    'nails': 'nail_salon', 'beauty': 'beauty_salon hair_salon skin_care_and_makeup hair_removal waxing',
    'barber': 'barber', 'clinic': 'doctors_office health_care outpatient_care_facility dermatology physical_therapy medical_service_organization plastic_and_reconstructive_surgery',
    'dentist': 'dental_clinic orthodontics endodontics cosmetic_dentistry',
    'pharmacy': 'pharmacy', 'optician': 'eyewear_store vision_or_eye_care_clinic',
    'phones': 'mobile_phone_store electronics_store', 'computer': 'computer_store it_service_and_computer_repair computer_hardware_company',
    'convenience': 'convenience_store', 'supermarket': 'supermarket superstore warehouse_club_store',
    'grocery': 'grocery_store food_and_beverage_store butcher_shop fishmonger',
    'clothes': 'clothing_store womens_clothing_store mens_clothing_store childrens_clothing_store fashion_and_apparel_store fashion_boutique fabric_store fashion_accessories_store shoe_store uniform_store swimwear_store custom_clothing_store',
    'secondhand': 'second_hand_store second_hand_clothing_store thrift_store',
    'crafts': 'arts_crafts_and_hobby_store souvenir_store gift_shop antique_store hobby_shop jewelry_store',
    'books': 'bookstore', 'flowers': 'florist flowers_and_gifts_store nursery_and_gardening_store',
    'pets': 'pet_store pet_groomer animal_or_pet_service',
    'laundry': 'laundromat laundry_service dry_cleaning',
    'scooters': 'motorcycle_rental_service scooter_rental_service',
    'tours': 'tour_operator travel_service travel_company travel_agent sightseeing_tour_agency bus_tour historical_tour',
    'bank': 'bank bank_or_credit_union credit_union', 'exchange': 'currency_exchange money_transfer_service',
    'printshop': 'printing_service sign_making t_shirt_printing_service',
    'language': 'language_school', 'gallery': 'art_gallery artist_studio',
    'fruit': 'produce_store', 'tailor': 'tailor sewing_and_alterations',
    'market': 'flea_market farmers_market night_market',
}
OVERTURE_WORD = {category: word for word, categories in GROUPS.items() for category in categories.split()}
OSM_SHOP = dict(coffee='coffee', bakery='bakery', tea='cafe', massage='massage', beauty='beauty', hairdresser='barber', optician='optician', mobile_phone='phones', electronics='phones', computer='computer', convenience='convenience', supermarket='supermarket', clothes='clothes', second_hand='secondhand', charity='secondhand', gift='crafts', craft='crafts', jewelry='crafts', books='books', florist='flowers', pet='pets', pet_grooming='pets', laundry='laundry', dry_cleaning='laundry', travel_agency='tours', copyshop='printshop', stationery='printshop', art='gallery', grocery='grocery', general='grocery', greengrocer='fruit', tailor='tailor', cosmetics='beauty')
OSM_AMENITY = dict(cafe='cafe', ice_cream='icecream', pharmacy='pharmacy', doctors='clinic', clinic='clinic', dentist='dentist', bank='bank', bureau_de_change='exchange', language_school='language', coworking_space='cowork', motorcycle_rental='scooters', scooter_rental='scooters', laundry='laundry', spa='spa', marketplace='market', arts_centre='gallery')
UNSAFE = re.compile(r'\b(cannabis|marijuana|weed|ganja|kratom|dispensary|alcohol|liquor|wine|beer|brewery|winery|cocktail|pub|nightclub|casino|gambling|lottery|bookmaker|weapons?|firearms?|guns?|ammunition|adult|erotic|brothel|stripclub|sexshop|tobacco|vape|hookah)\b|กัญชา|กระท่อม|เหล้า|เบียร์|คาสิโน|การพนัน|อาวุธ|ปืน|เซ็กซ์', re.I)


def norm(value):
    return ''.join(c for c in unicodedata.normalize('NFKC', str(value)).casefold() if c.isalnum() or unicodedata.category(c).startswith('M'))


def closed(tags, status=''):
    if 'closed' in str(status).lower() or status in ('inactive', 'disused', 'abandoned'):
        return True
    if any(str(tags.get(k, '')).lower() in ('yes', 'true', '1') for k in ('disused', 'abandoned', 'demolished', 'closed')):
        return True
    return tags.get('opening_hours') in ('closed', 'off') or any(k.startswith(('disused:', 'abandoned:', 'demolished:', 'removed:', 'was:')) and k.split(':', 1)[1] in ('shop', 'amenity', 'tourism') for k in tags)


def safety(categories, tags, names):
    text = ' '.join([*categories, *names, *(str(tags.get(k, '')) for k in ('shop', 'amenity', 'cuisine', 'product', 'healthcare', 'club', 'gambling'))]).replace('_', ' ')
    if UNSAFE.search(text):
        return 'excluded_product_or_activity'
    if any(str(tags.get(k, '')).lower() in ('yes', 'only', 'retail') for k in ('alcohol', 'drink:alcohol', 'cannabis', 'gambling')):
        return 'excluded_product_or_activity'
    if any(c in ('bar', 'bar_and_grill_restaurant', 'lounge', 'dance_club', 'nightlife_venue', 'beer_garden', 'tapas_bar', 'hotel_bar') or c.endswith('_bar') and c not in ('smoothie_juice_bar','salad_bar') for c in categories) or tags.get('amenity') in ('bar', 'pub', 'biergarten', 'nightclub'):
        return 'bar_left_unmarked'
    return None


def refine(word, tags, names):
    name = ' '.join(names).casefold()
    cuisine = str(tags.get('cuisine', '')).casefold()
    if word in ('coffee', 'cafe'):
        if re.search(r'special[ti]alty|specialty|roaster|slow\s*bar|กาแฟพิเศษ|โรงคั่ว', name) or tags.get('coffee') == 'specialty':
            return 'specialtycoffee'
        if 'bubble' in cuisine or 'ชานม' in name or 'bubble tea' in name:
            return 'bubbletea'
        if 'juice' in cuisine or 'smoothie' in cuisine:
            return 'juice'
        return 'cafe'
    if word in ('restaurant', 'thaifood', 'noodles', 'vegan', 'brunch'):
        if tags.get('diet:vegan') == 'only': return 'vegan'
        for tokens, kind in [('khao_soi|khao soi|khaosoi|ข้าวซอย', 'khaosoi'), ('northern|lanna food|อาหารเหนือ', 'northern'), ('noodle|ก๋วยเตี๋ยว', 'noodles'), ('vegan', 'vegan'), ('japanese|sushi', 'japanese'), ('korean', 'korean'), ('pizza', 'pizza'), ('burger', 'burger'), ('brunch|breakfast', 'brunch')]:
            if re.search(tokens, cuisine + ' ' + name): return kind
    if word == 'hotel' and ('boutique' in name or 'บูติก' in name or tags.get('hotel') == 'boutique'):
        return 'boutiquehotel'
    if word == 'beauty' and ('nail' in name or 'เล็บ' in name or tags.get('beauty') == 'nails'):
        return 'nails'
    if word == 'clothes' and (tags.get('second_hand') in ('yes', 'only') or re.search(r'second.hand|มือสอง|vintage', name)):
        return 'secondhand'
    return word


def classify(categories, tags, names):
    rejected = safety(categories, tags, names)
    if rejected: return None, rejected
    word = None
    if tags:
        a, s, t = (tags.get(k, '') for k in ('amenity', 'shop', 'tourism'))
        word = OSM_SHOP.get(s) or OSM_AMENITY.get(a)
        if a in ('restaurant', 'fast_food', 'food_court'): word = 'thaifood' if 'thai' in tags.get('cuisine', '') else 'restaurant'
        if t in ('hotel', 'motel'): word = 'hotel'
        if t in ('guest_house', 'apartment', 'chalet'): word = 'guesthouse'
        if t == 'hostel': word = 'hostel'
        if t == 'gallery': word = 'gallery'
        if tags.get('sport') == 'yoga': word = 'yoga'
        elif tags.get('leisure') == 'fitness_centre': word = 'fitness'
        if tags.get('office') == 'coworking': word = 'cowork'
        if tags.get('office') in ('travel_agent', 'guide'): word = 'tours'
        if tags.get('healthcare') in ('clinic', 'doctor', 'dentist'): word = 'dentist' if tags['healthcare'] == 'dentist' else 'clinic'
        if tags.get('craft') in ('handicraft', 'basket_maker', 'pottery'): word = 'crafts'
        if tags.get('craft') == 'bakery': word = 'bakery'
    else:
        primary = categories[0] if categories else ''
        word = OVERTURE_WORD.get(primary)
        if not word and (primary.endswith('_restaurant') or primary in ('restaurant', 'food_court', 'diner', 'cafeteria', 'sandwich_shop', 'steakhouse', 'food_truck_stand')):
            word = 'thaifood' if primary == 'thai_restaurant' else 'restaurant'
    return (refine(word, tags, names), None) if word else (None, 'unsupported_category')


def osm_position(e):
    if 'lon' in e and 'lat' in e: return flat(e['lon'], e['lat'])
    if 'center' in e: return flat(e['center']['lon'], e['center']['lat'])
    if 'bounds' in e:
        b = e['bounds']; return flat((b['minlon'] + b['maxlon']) / 2, (b['minlat'] + b['maxlat']) / 2)
    geometry = e.get('geometry') or []
    if geometry: return flat(sum(p['lon'] for p in geometry) / len(geometry), sum(p['lat'] for p in geometry) / len(geometry))
    return None


def contains(box, x, z):
    return box[0] <= x <= box[2] and box[1] <= z <= box[3]


def load_places(boxes):
    counts, records, unsupported = collections.Counter(), [], collections.Counter()
    sources = [('overture', json.loads((ROOT / 'raw-2026/overture-places.json').read_text())), ('osm', json.loads((ROOT / 'raw-2026/osm-all.json').read_text())['elements'])]
    for source, elements in sources:
        counts[source + '_input'] = len(elements)
        for e in elements:
            tags = e.get('tags', {}) if source == 'osm' else {}
            # OSM geometry nodes without business tags are not place candidates.
            if source == 'osm' and not any(k in tags or any(t.endswith(':' + k) for t in tags) for k in ('shop', 'amenity', 'tourism', 'office', 'craft', 'healthcare', 'leisure')):
                counts['osm_nonplace_elements'] += 1; continue
            p = osm_position(e) if source == 'osm' else flat(e['lon'], e['lat'])
            if p is None or not all(math.isfinite(v) for v in p): counts[source + '_missing_position'] += 1; continue
            if not any(contains(b, *p) for b in boxes): counts[source + '_outside_area'] += 1; continue
            counts[source + '_in_area'] += 1
            confidence = e.get('confidence', tags.get('confidence', 1 if source == 'osm' else None))
            try: confidence = float(confidence)
            except (TypeError, ValueError): confidence = -1
            if not math.isfinite(confidence) or confidence < MIN_CONFIDENCE:
                counts[source + '_below_confidence'] += 1; continue
            if source == 'osm' and 'confidence' not in e and 'confidence' not in tags: counts['osm_without_confidence'] += 1
            if source == 'osm':
                names = [v for k, v in tags.items() if k in ('name', 'alt_name', 'official_name', 'short_name') or k.startswith('name:')]
                names = [n.strip() for value in names for n in value.split(';') if n.strip()]
                categories = []; ident = f"osm/{e['type']}/{e['id']}"
                provenance = [{'dataset': 'OpenStreetMap', 'license': 'ODbL-1.0', 'record_id': str(e['id'])}]
            else:
                n = e.get('names') or {}; names = [n['primary']] if n.get('primary') else []
                for value in (n.get('common') or {}).values():
                    if isinstance(value, str): names.append(value)
                taxonomy = e.get('taxonomy') or {}; primary = taxonomy.get('primary') or e.get('basic_category')
                categories = [primary] if primary else []
                categories += [c for c in (taxonomy.get('alternates') or []) if isinstance(c, str)]
                ident = 'overture/' + e['id']; provenance = e.get('sources') or []
                if any('google' in str(s.get('dataset', '')).lower() or 'google' in str(s.get('provider', '')).lower() for s in provenance):
                    counts['excluded_google_source'] += 1; continue
            word, reason = classify(categories, tags, names)
            if closed(tags, e.get('operating_status', '')): reason = 'closed'; word = None
            if reason == 'unsupported_category': unsupported[(categories or [tags.get('shop') or tags.get('amenity') or tags.get('tourism') or 'other'])[0]] += 1
            records.append(dict(id=ident, source=source, x=p[0], z=p[1], names=names, keys={norm(n) for n in names if norm(n)}, confidence=confidence, word=word, reason=reason, provenance=provenance))
    return records, counts, unsupported


def same_place(a, b):
    if math.hypot(a['x'] - b['x'], a['z'] - b['z']) > DEDUP_METRES: return False
    if a['keys'] & b['keys']: return True
    # Avoid fuzzy matches of short generic names; no transliteration guess.
    return any(min(len(x), len(y)) >= 8 and difflib.SequenceMatcher(None, x, y).ratio() >= .92 for x in a['keys'] for y in b['keys'])


def deduplicate(records):
    groups, grid = [], collections.defaultdict(list)
    for r in sorted(records, key=lambda r: (r['source'] != 'osm', -r['confidence'], r['id'])):
        gx, gz = math.floor(r['x'] / 30), math.floor(r['z'] / 30)
        candidates = sorted({i for x in range(gx-1, gx+2) for z in range(gz-1, gz+2) for i in grid[x,z]})
        match = next((i for i in candidates if same_place(r, groups[i][0])), None)
        if match is None:
            match = len(groups); groups.append([]); grid[gx,gz].append(match)
        groups[match].append(r)
    return groups


def point_in_polygon(x, z, points):
    inside = False
    for i, (a,b) in enumerate(points):
        c,d = points[(i+1) % len(points)]
        if segment_distance(x,z,(a,b),(c,d)) < 1e-7: return True
        if (b > z) != (d > z) and x < a + (c-a)*(z-b)/(d-b): inside = not inside
    return inside


def segment_distance(x, z, a, b):
    u,v = b[0]-a[0], b[1]-a[1]
    t = max(0, min(1, ((x-a[0])*u+(z-a[1])*v)/(u*u+v*v or 1)))
    return math.hypot(x-a[0]-u*t, z-a[1]-v*t)


class Placement:
    def __init__(self, houses):
        self.houses = {h['id']: h for h in houses}; self.grid = collections.defaultdict(set); self.used = set()
        for h in houses:
            xs,zs = zip(*h['points'])
            for x in range(math.floor(min(xs)/32), math.floor(max(xs)/32)+1):
                for z in range(math.floor(min(zs)/32), math.floor(max(zs)/32)+1): self.grid[x,z].add(h['id'])

    def place(self, r):
        x,z = r['x'],r['z']; gx,gz = math.floor(x/32),math.floor(z/32)
        ids = sorted({i for a in range(gx-1,gx+2) for b in range(gz-1,gz+2) for i in self.grid[a,b]})
        inside = [i for i in ids if point_in_polygon(x,z,self.houses[i]['points'])]
        choices = []
        for i in ids:
            h = self.houses[i]; points = h['points']
            for side,unit,sx,sz in h['slots']:
                if (i,side,unit) in self.used: continue
                # Distance is to this unit's segment, not to a distant corner of the wall.
                a,b = points[side],points[(side+1)%len(points)]
                n = max(1, math.floor(math.hypot(b[0]-a[0],b[1]-a[1])/4+.5))
                start = [a[k]+(b[k]-a[k])*unit/n for k in (0,1)]
                end = [a[k]+(b[k]-a[k])*(unit+1)/n for k in (0,1)]
                distance = segment_distance(x,z,start,end)
                if i not in inside and distance > FRONT_METRES: continue
                choices.append((i not in inside,distance,math.hypot(sx-x,sz-z),i,side,unit,sx,sz))
        if not choices: return None, 'containing_house_and_nearby_fronts_full' if inside else 'no_free_front_within_14m'
        outside,distance,_,i,side,unit,sx,sz = min(choices)
        self.used.add((i,side,unit))
        return dict(house=i, side=side, unit=unit, x=round(sx,5), z=round(sz,5), source_x=round(x,3), source_z=round(z,3), distance_m=round(distance,3), method='near_front' if outside else 'inside'), None


def main():
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument('--check', action='store_true', help='rebuild in memory and fail if generated files differ'); args = parser.parse_args()
    output = ROOT / 'city/shops-2026'; output.mkdir(exist_ok=True)
    before_path = output / 'before.json'
    previous = json.loads((ROOT/'city/shops.json').read_text())
    if not before_path.exists():
        if args.check: raise SystemExit('Missing before.json; run the importer once first')
        before_path.write_text(json.dumps(dict(shops=len(previous['shops']), by_word=dict(collections.Counter(previous['words'][s[1]] for s in previous['shops'])), kinds=previous['kinds']), ensure_ascii=False, indent=2)+'\n')
    before = json.loads(before_path.read_text())
    boxes = [[-985,-985,1000,965],json.loads((ROOT/'raw-2026/east-town.json').read_text())['box']]
    records,counts,unsupported = load_places(boxes); groups = deduplicate(records)
    counts['duplicates_removed'] = len(records)-len(groups)
    counts['cross_source_groups'] = sum(len({r['source'] for r in g}) > 1 for g in groups)
    houses = json.loads(subprocess.check_output(['bun', str(ROOT/'city/tools/shop-fronts.mjs')], cwd=ROOT))
    placement = Placement(houses); placed, audit, exclusions, rejected = [], [], [], collections.Counter()
    selected = []
    for group in groups:
        reasons = {r['reason'] for r in group}
        reason = next((r for r in ('closed','excluded_product_or_activity','bar_left_unmarked') if r in reasons), None)
        supported = [r for r in group if r['word']]
        if reason or not supported:
            rejected[reason or 'unsupported_category'] += 1
            exclusions.append(dict(records=[r['id'] for r in group],reason=reason or 'unsupported_category'))
            continue
        # Prefer explicit OSM tags, then the most confident Overture observation.
        representative = min(supported, key=lambda r:(r['source']!='osm',-r['confidence'],r['id']))
        selected.append((representative, group))
    # Contained observations get their own house before any outside point takes a slot.
    def contained(r):
        gx,gz = math.floor(r['x']/32),math.floor(r['z']/32)
        return any(point_in_polygon(r['x'],r['z'],placement.houses[i]['points']) for i in placement.grid[gx,gz])
    selected.sort(key=lambda item:(not contained(item[0]),-item[0]['confidence'],item[0]['source']!='osm',item[0]['id']))
    for r,group in selected:
        slot,reason = placement.place(r)
        if reason:
            rejected[reason] += 1
            exclusions.append(dict(records=[member['id'] for member in group],word=r['word'],x=round(r['x'],3),z=round(r['z'],3),reason=reason))
            continue
        placed.append((slot['house'],r['word'],slot['x'],slot['z']))
        provenance = [dict(dataset=s.get('dataset'),license=s.get('license'),record_id=s.get('record_id'),version=s.get('version')) for member in group for s in member['provenance']]
        audit.append(dict(**slot, word=r['word'], confidence=r['confidence'], records=[member['id'] for member in group], sources=provenance))
    words = sorted(set(CANONICAL) | {row[1] for row in placed})
    kinds = {row[0]:row for row in before['kinds']}
    for house,word,_,_ in placed:
        if word in ('hotel','boutiquehotel','guesthouse','hostel') and house not in kinds: kinds[house] = [house,'stay',0]
    credit = '© OpenStreetMap contributors (ODbL 1.0); Overture Maps Foundation, release '+(ROOT/'raw-2026/release.txt').read_text().strip()+' (CDLA-Permissive-2.0, Apache-2.0, CC0-1.0). Modified 2026-12-28; see city/NOTICE.md.'
    result = dict(credit=credit, words=words, shops=[[h,words.index(w),x,z] for h,w,x,z in sorted(placed)], kinds=[kinds[i] for i in sorted(kinds)])
    after = collections.Counter(w for _,w,_,_ in placed)
    stats = dict(release=(ROOT/'raw-2026/release.txt').read_text().strip(),boxes=boxes, thresholds=dict(confidence=MIN_CONFIDENCE,dedup_metres=DEDUP_METRES,front_metres=FRONT_METRES),inputs={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((ROOT/'raw-2026').glob('*')) if p.is_file()},counts=dict(sorted(counts.items())),rejected=dict(sorted(rejected.items())),unsupported_categories=dict(unsupported.most_common()),before=before['shops'],after=len(placed),by_word={w:dict(before=before['by_word'].get(w,0),after=after[w]) for w in sorted(set(words)|set(before['by_word']))},unplaced=sum(rejected[k] for k in ('containing_house_and_nearby_fronts_full','no_free_front_within_14m')),regions=dict(moat=sum(x<=1000 for _,_,x,z in placed),east=sum(x>1000 for _,_,x,z in placed)),source_licenses=dict(collections.Counter(s['license'] for a in audit for s in a['sources'])),source_providers=dict(collections.Counter(s['dataset'] for a in audit for s in a['sources'])),houses=len(houses),front_units=sum(len(h['slots']) for h in houses))
    files = {ROOT/'city/shops.json':json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',output/'report.json':json.dumps(stats,ensure_ascii=False,indent=2)+'\n',output/'placements.json':json.dumps(audit,ensure_ascii=False,separators=(',',':'))+'\n',output/'excluded.json':json.dumps(exclusions,ensure_ascii=False,separators=(',',':'))+'\n'}
    for path,text in files.items():
        if args.check:
            if not path.exists() or path.read_text()!=text: raise SystemExit(f'Out of date: {path.relative_to(ROOT)}')
        else: path.write_text(text)
    print('word                    before   now')
    for word,numbers in stats['by_word'].items(): print(f"{word:24} {numbers['before']:6} {numbers['after']:6}")
    print(f"TOTAL {before['shops']} -> {len(placed)}; unplaced {stats['unplaced']}; duplicates removed {counts['duplicates_removed']}")
    print('Excluded:',dict(rejected)); print('Regions:',stats['regions'])
    if args.check: print('Generated files are reproducible.')


if __name__ == '__main__': main()
