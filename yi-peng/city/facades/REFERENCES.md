# What the walls were modelled after

About 120 free photographs of Chiang Mai on Wikimedia Commons were looked at, none copied: every shape is built by `cells.py`, every surface by the
shaders in `bits.py`. The photographs stay in `refs/`, which git ignores. Names, prices, logos and people seen there were left out on purpose.

## What was seen, and where it went

| Seen | Source | Used in |
|---|---|---|
| Row on Phra Pok Klao Road, 2023: white three-storey units, balconies with turned concrete balusters, sliding window with an air-conditioner beside it, small brown tiled roof over the shops, red and white kerb | [ตึกแถวริมถนนพระปกเกล้า](https://commons.wikimedia.org/wiki/File:%E0%B8%95%E0%B8%B6%E0%B8%81%E0%B9%81%E0%B8%96%E0%B8%A7%E0%B8%A3%E0%B8%B4%E0%B8%A1%E0%B8%96%E0%B8%99%E0%B8%99%E0%B8%9E%E0%B8%A3%E0%B8%B0%E0%B8%9B%E0%B8%81%E0%B9%80%E0%B8%81%E0%B8%A5%E0%B9%89%E0%B8%B2_%E0%B8%AD.%E0%B9%80%E0%B8%A1%E0%B8%B7%E0%B8%AD%E0%B8%87_%E0%B8%88.%E0%B9%80%E0%B8%8A%E0%B8%B5%E0%B8%A2%E0%B8%87%E0%B9%83%E0%B8%AB%E0%B8%A1%E0%B9%88.jpg) CC BY-SA 4.0 | `balcony_concrete`, `windows_three_ac`, CANOPY_TILES, BALCONY_CONCRETE |
| Street in Si Phum, 23 December 2026: two and three floors, black rain streaks under every ledge, thin concrete canopy, folding cloth awning, bundles of cable, potted plants on the pavement | [Streets of Si Phum](https://commons.wikimedia.org/wiki/File:Streets_of_Si_Phum_in_the_late_afternoon.jpg) CC BY-SA 4.0 | the rain dirt of all plaster, `closed_wall_ac`, `plaster_pipe_ac`, CANOPY, AWNING_ROLL |
| Terrace on Sitthiwong Road, 2026: every unit about 4 m, windows in a band of three or four over a plain parapet, folding steel gate below, corrugated iron over the pavement in faded red and green, pickup in front | [Sitthiwong Road](https://commons.wikimedia.org/wiki/File:%D0%A3%D0%BB%D0%B8%D1%86%D0%B0_%D0%A1%D0%B8%D1%82%D1%82%D1%85%D0%B8%D0%B2%D0%BE%D0%BD%D0%B3_(20260427134604).jpg) CC BY-SA 4.0 | `folding_steel_gate`, `garage_gate`, `louvre_glass`, `windows_grille`, AWNING_PLAIN |
| Tha Phae Road: units with roller shutters, louvres above, a green modern glass front between grey old ones | [4157](https://commons.wikimedia.org/wiki/File:Tha_Phae_Road_(4157).jpg), [4158](https://commons.wikimedia.org/wiki/File:Tha_Phae_Road_(4158).jpg) CC BY 3.0 | `shutter_grey`, `shutter_two_small`, `glass_big` |
| Wichayanon Road by the market: concrete fins, cages of burglar bars, stains, tiled pent roof | [2018](https://commons.wikimedia.org/wiki/File:Wichayanon_Road_in_Chiang_Mai.jpg) CC BY-SA 4.0 | `windows_grille`, `office_band`, CANOPY_TILES |
| Old teak row on Charoen Rat Road: boarded upper floor with louvred shutters, white end wall black with rain, brick showing through at the foot, big pots at every post | [1](https://commons.wikimedia.org/wiki/File:Charoen_Rajd_Road_in_Chiang_Mai_1.jpg), [2](https://commons.wikimedia.org/wiki/File:Charoen_Rajd_Road_in_Chiang_Mai_2.jpg) CC BY-SA 4.0 | `teak_boards_window`, `teak_shutters`, `plaster_stained`, PLANT_BIG |
| Folding shop doors of old boards with a carved, pierced panel over them, Chang Moi | [panoramio 91](https://commons.wikimedia.org/wiki/File:Chang_Moi,_Mueang_Chiang_Mai_District,_Chiang_Mai,_Thailand_-_panoramio_(91).jpg) CC BY-SA 3.0 | `folding_teak_doors` |
| Teak houses in the middle of town, 2009 and 2012 | [Traditional wooden house](https://commons.wikimedia.org/wiki/File:Traditional_wooden_house_in_Chiang_Mai_city.jpg) public domain, [Chang Khlan](https://commons.wikimedia.org/wiki/File:Chang_Khlan,_Mueang_Chiang_Mai_District,_Chiang_Mai,_Thailand_-_panoramio_(3).jpg) CC BY 3.0 | `teak_boards`, `teak_balcony`, BALCONY_TEAK |
| Teak houses on posts in the museum garden of the university | [เรือนไทยภาคเหนือ](https://commons.wikimedia.org/wiki/File:%E0%B9%80%E0%B8%A3%E0%B8%B7%E0%B8%AD%E0%B8%99%E0%B9%84%E0%B8%97%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%84%E0%B9%80%E0%B8%AB%E0%B8%99%E0%B8%B7%E0%B8%AD_%E0%B8%A8%E0%B8%B9%E0%B8%99%E0%B8%A2%E0%B9%8C%E0%B8%A7%E0%B8%B1%E0%B8%92%E0%B8%99%E0%B8%98%E0%B8%A3%E0%B8%A3%E0%B8%A1%E0%B9%80%E0%B8%8A%E0%B8%B5%E0%B8%A2%E0%B8%87%E0%B9%83%E0%B8%AB%E0%B8%A1%E0%B9%88_(1).jpg) CC BY 4.0 | `teak_house_ground` |
| Self-service laundries: steel drums in two rows, wooden and coloured panels, very bright at night | [Mermasis](https://commons.wikimedia.org/wiki/File:Chiang_Mai_laundromats_Mermasis_20191230b.jpg), [Laundrybar](https://commons.wikimedia.org/wiki/File:Laundrybar_Chiang_Mai_20191227a.jpg) CC BY-SA 4.0 | `laundry_machines` |
| Foot massage by night: deep chairs, warm walls, pictures of flowers | [Foot massage](https://commons.wikimedia.org/wiki/File:Chiangmai_foot_massage.JPG) public domain | `massage` |
| Khao soi kitchen, chicken-rice cart: steel cart with glass case and bicycle wheels, red stools, steel pots | [Khao soi](https://commons.wikimedia.org/wiki/File:2014_1204_Khao_soi_restaurant.jpg), [cart](https://commons.wikimedia.org/wiki/File:2014_0526_Khao_man_kai_vendor_Chiang_Mai.jpg) CC BY-SA 4.0 | `noodle_shop` |
| Viharn with white walls and gilded, flame-topped window frames | [Chiang Mai 126](https://commons.wikimedia.org/wiki/File:Chiang_Mai_(126)_(28359530035).jpg) CC BY 2.0 | `temple_wall_window`, `temple_door`, `temple_wall` |
| Small convenience shops at the corner: glass over the whole front, white canopy, light band | several, brand left out | `convenience_glass` (own colours: two blues) |
| Lanes: garden walls with coping, iron gates, bougainvillea, bamboo | [Moon Muang Soi 7](https://commons.wikimedia.org/wiki/File:Chiang_Mai_-_Moonmuang_Road_Soi_7_-_0001.jpg), [Chang Moi Kao](https://commons.wikimedia.org/wiki/File:Chiang_Mai_-_Chang_Moi_Kao_Road_-_0001.jpg) CC BY-SA 3.0 | `garden_wall_with_gate`, `house_porch` |
| Steel water tanks standing in threes on the roofs | [Temples 2015](https://commons.wikimedia.org/wiki/File:Chiang_Mai_-_Temples_(24664188366).jpg) CC BY 2.0 | WATER_TANK_STEEL |

## Sizes

Unit 4.00 m, floor 3.20 m (the grid of the sheet; terraces in the photographs show 3.5 to 4 m, `../../MAPDATA.md` counts a floor as 3.2 m). Everything else is an
ordinary trade size, not measured on site: shutter slats 75 mm, doors 2.0 to 2.2 m, sliding windows about 1.0 x 1.3 m, condensers 0.80 x 0.55 m, ventilation blocks
0.19 m, bricks 165 x 55 mm (local) and 215 x 62 mm (decorative), stools 0.45 m, tables 0.74 m, motorbikes about 0.75 m wide at the mirrors.

## Simplified or made up

- No cell is a portrait of one house; each puts together what is usual. Shops, goods, pictures and the map in `tour_desk` (an invented country) are made up.
- No lettering anywhere: signs, price cards, calendars, licence plates and meters are blank. The crosses on `pharmacy` and `clinic` are the general sign.
- Pilasters are 10 cm in every cell and the floor band 18 cm, so that cells join; real terraces vary.
- Balconies in the sheet are set back into the house; those that stand out are parts.
- `temple_*` show frames, lacquer and stencil patterns only. No Buddha image, no guardian figure; the vase of plenty on the wall follows Lanna wall painting in general.
- `french_windows` and `brick_arch` stand for the boutique hotels of the last twenty years, not for old Chiang Mai.
- The rain dirt is stronger than on a freshly painted house and weaker than on the worst.
