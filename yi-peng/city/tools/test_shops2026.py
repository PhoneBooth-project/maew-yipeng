"""Boundary and regression cases for the offline shop merger (stdlib only)."""
import unittest
import json
from pathlib import Path
import tempfile
from unittest.mock import patch
from shops2026 import Placement, classify, closed, deduplicate, same_place, point_in_polygon


def record(name, x=0, z=0, source='overture', ident='1', **extra):
    from shops2026 import norm
    return dict(names=[name], keys={norm(name)} if name else set(), x=x, z=z,
                source=source, id=ident, confidence=.8, **extra)


def house(ident=1, offset=0, slots=True):
    return dict(id=ident, points=[[offset,0],[offset+8,0],[offset+8,8],[offset,8]],
                slots=[[0,0,offset+2,0],[0,1,offset+6,0]] if slots else [])


class Categories(unittest.TestCase):
    def test_required_specific_kinds(self):
        cases = [(['coffee_shop'],{},['Small Roastery'],'specialtycoffee'),
                 (['coffee_shop'],{},['Coffee House'],'cafe'),
                 (['thai_restaurant'],{},['ข้าวซอย'],'khaosoi'),
                 (['thai_restaurant'],{},['อาหารเหนือ'],'northern'),
                 (['bubble_tea_shop'],{},['Tea'],'bubbletea'),
                 (['smoothie_juice_bar'],{},['Fresh'],'juice'),
                 (['hotel'],{},['A Boutique Stay'],'boutiquehotel'),
                 ([],{'shop':'beauty','beauty':'nails'},['Beauty'],'nails'),
                 ([],{'amenity':'restaurant','diet:vegan':'only'},['Kitchen'],'vegan'),
                 ([],{'shop':'clothes','second_hand':'yes'},['Clothes'],'secondhand'),
                 ([],{'sport':'yoga','leisure':'fitness_centre'},['Studio'],'yoga')]
        for categories,tags,names,expected in cases:
            with self.subTest(expected=expected): self.assertEqual(classify(categories,tags,names),(expected,None))

    def test_unsafe_secondary_category_and_names_override_safe_primary(self):
        for categories,tags,names in [(['cafe','cannabis_dispensary'],{},['Cafe']),
                                     (['pharmacy'],{},['Cannabis Clinic']),
                                     ([],{'shop':'convenience','alcohol':'yes'},['Store']),
                                     (['restaurant'],{},['Beer and Grill']),
                                     (['lottery_vendor'],{},['Tickets']),
                                     ([],{'shop':'weapons'},['Store']),
                                     (['adult_entertainment_venue'],{},['Club'])]:
            with self.subTest(categories=categories): self.assertIsNone(classify(categories,tags,names)[0])

    def test_bar_unmarked_but_juice_is_not_alcohol(self):
        self.assertEqual(classify(['bar'],{},['Evening']), (None,'bar_left_unmarked'))
        self.assertEqual(classify(['smoothie_juice_bar'],{},['Juice'])[0], 'juice')

    def test_unknown_category_not_invented_from_name(self):
        self.assertEqual(classify(['real_estate_service'],{},['Coffee House']), (None,'unsupported_category'))

    def test_lifecycle_tags(self):
        for tags,status in [({},'permanently_closed'),({},'temporarily_closed'),({'disused:shop':'cafe'},''),({'opening_hours':'closed'},''),({'abandoned':'yes'},'')]:
            self.assertTrue(closed(tags,status))
        self.assertFalse(closed({},None)); self.assertFalse(closed({'opening_hours':'Mo-Fr 09:00-17:00'},'open'))

    def test_input_confidence_boundary_missing_and_osm_policy(self):
        import shops2026
        with tempfile.TemporaryDirectory(dir=shops2026.ROOT/'city/shops-2026',prefix='test-') as folder:
            root=Path(folder); (root/'raw-2026').mkdir()
            base=dict(lon=98.9859,lat=18.7883,names={'primary':'Example'},taxonomy={'primary':'cafe'},sources=[])
            places=[dict(base,id=str(i),confidence=value) for i,value in enumerate([.5499,.55,.9,None,float('nan')])]
            osm={'elements':[dict(type='node',id=1,lon=98.9859,lat=18.7883,tags={'amenity':'cafe'})]}
            (root/'raw-2026/overture-places.json').write_text(json.dumps(places))
            (root/'raw-2026/osm-all.json').write_text(json.dumps(osm))
            with patch.object(shops2026,'ROOT',root):
                records,counts,_=shops2026.load_places([[-10,-10,10,10]])
            self.assertEqual([r['confidence'] for r in records],[.55,.9,1])
            self.assertEqual(counts['overture_below_confidence'],3)
            self.assertEqual(counts['osm_without_confidence'],1)


class Identity(unittest.TestCase):
    def test_same_name_cross_sources_and_punctuation(self):
        groups=deduplicate([record('Example Café',source='osm'),record('EXAMPLE-CAFÉ',x=12,ident='2')])
        self.assertEqual(len(groups),1)
        self.assertEqual(len(groups[0]),2)

    def test_distance_boundary_and_other_branch(self):
        self.assertTrue(same_place(record('Cafe'),record('Cafe',x=30)))
        self.assertFalse(same_place(record('Cafe'),record('Cafe',x=30.001)))
        self.assertEqual(len(deduplicate([record('Cafe'),record('Cafe',x=100,ident='2')])),2)

    def test_unnamed_and_different_neighbors_remain_distinct(self):
        self.assertFalse(same_place(record(''),record('')))
        self.assertFalse(same_place(record('Cat'),record('Car')))

    def test_multilingual_alias_and_small_typo(self):
        a=record('Example Coffee'); a['keys'].add('กาแฟตัวอย่าง')
        self.assertTrue(same_place(a,record('กาแฟตัวอย่าง',x=5)))
        self.assertTrue(same_place(a,record('Example Coffe',x=5)))


class Fronts(unittest.TestCase):
    def test_containment_and_boundary(self):
        p=house()['points']
        self.assertTrue(point_in_polygon(4,4,p)); self.assertTrue(point_in_polygon(0,4,p))
        self.assertFalse(point_in_polygon(-.01,4,p))

    def test_one_per_unit_then_nearby_front_fallback(self):
        p=Placement([house(),house(2,9)])
        first,_=p.place(record('A',x=2,z=4)); second,_=p.place(record('B',x=2,z=4))
        self.assertEqual(first['house'],1);self.assertEqual(second['house'],1)
        self.assertNotEqual(first['unit'],second['unit'])
        third,reason=p.place(record('C',x=2,z=4))
        self.assertEqual(third['house'],2);self.assertEqual(third['method'],'near_front')
        self.assertLessEqual(third['distance_m'],14)
        p.place(record('D',x=2,z=4))
        last,reason=p.place(record('E',x=2,z=4))
        self.assertIsNone(last);self.assertEqual(reason,'containing_house_and_nearby_fronts_full')

    def test_containing_house_even_when_its_front_is_over_14m(self):
        h=dict(id=1,points=[[0,0],[8,0],[8,40],[0,40]],slots=[[0,0,2,0]])
        placed,_=Placement([h]).place(record('A',x=2,z=30))
        self.assertEqual(placed['method'],'inside');self.assertEqual(placed['distance_m'],30)

    def test_front_distance_inclusive_14m(self):
        p=Placement([house()]);placed,_=p.place(record('A',x=2,z=-14))
        self.assertEqual(placed['distance_m'],14)
        self.assertIsNone(Placement([house()]).place(record('B',x=2,z=-14.001))[0])

    def test_nearest_point_on_front_unit_not_house_back(self):
        # Close to the rear wall but 20m from the only usable front: reject.
        h=dict(id=1,points=[[0,0],[8,0],[8,20],[0,20]],slots=[[0,0,2,0]])
        self.assertIsNone(Placement([h]).place(record('A',x=2,z=21))[0])

    def test_no_front_means_no_placement(self):
        self.assertIsNone(Placement([house(slots=False)]).place(record('A',x=2,z=4))[0])


if __name__ == '__main__': unittest.main()
