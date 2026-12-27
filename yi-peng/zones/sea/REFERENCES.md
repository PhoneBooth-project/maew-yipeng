# References — ทะเลเชียงใหม่ (dream shore)

## Real place and cultural details

- [Doi Suthep–Pui National Park, Thailand Ministry of Foreign Affairs](https://image.mfa.go.th/mfa/0/uK8Kxy2oDV/Chiang_Mai_2022.pdf#page=11) — the 262 km² park spans Mueang Chiang Mai, Mae Rim and Hang Dong.  This supports the scene’s forested, layered Doi Suthep backdrop rather than bare geometric mountains.
- [Chiang Mai landscapes, Tourism Authority of Thailand](https://www.tatnews.org/2021/05/exploring-chiang-mais-many-natural-and-man-made-wonders/) — Doi Suthep has views over surrounding countryside and Doi Pui is known for sunset views.  Used for a westward dusk composition, warm low sun, cool receding ridges and valley mist.
- [Highway 108 / Chiang Mai–Hang Dong road, Tourism Authority of Thailand craft route](https://tourismproduct.tourismthailand.org/api/v1/files/documents/8d65f8e7-2a51-462b-b687-60b6ec5b65c0.pdf#page=144) — Highway 108 meets Highway 121 near the southern Chiang Mai craft corridor.  The incoming road in `site.json` is treated as this real Chiang Mai–Hang Dong route before the fictional coast begins.
- [Yi Peng recognised as a Lanna tradition, Tourism Authority of Thailand](https://www.tatnews.org/2024/07/thailands-wat-arun-and-yi-peng-festival-recognised-as-world-night-view-heritage-sites/) — Yi Peng is a northern Lanna tradition incorporated with Loi Krathong at the full moon of the twelfth lunar month.  Chiang Mai uses colourful hanging lanterns at homes and temples and releases *khom loi*.
- [Lanna floating lanterns, Ministry of Foreign Affairs / Department of Fine Arts](https://image.mfa.go.th/mfa/0/uK8Kxy2oDV/Culture_Ways_of_Life_and_Wisdom_-_Part_2.pdf#page=15) — bamboo frames are covered in saa paper or hand-woven cotton and decorated with auspicious cut paper.  The documented inherited forms are *khom rang mot som* (red-ant nest / dharma-wheel), *khom dao* (star), *khom hai* (jar), *khom ngiao*, *khom krabok* (cylinder), *khom hu kratai* (rabbit-ear), *khom dokbua* (lotus), *khom yipun* and *khom phat* (spinning silhouette).  These establish the five-plus lantern silhouettes in `props.py`.
- [Khom krabok construction, Ministry of Foreign Affairs / Department of Fine Arts](https://image.mfa.go.th/mfa/0/uK8Kxy2oDV/Culture_Ways_of_Life_and_Wisdom_-_Part_2.pdf#page=18) — cylinder lanterns may be round or square, with a hard-paper base carrying a *phang prathit* lamp.  Used for visible bamboo ribs, paper skin, tassels and a protected warm light.
- [Lanna sand chedi, Chiang Mai National Museum / Fine Arts Department](https://www.finearts.go.th/chiangmaimuseum/categorie/general?dropdown_1=61&page=12) — Lanna sand chedis return sand to temple grounds, are built in rising bamboo-ring layers, and may receive *tung* flags.  The document gives a historical Chiang Mai example of people bringing Ping River sand to temples.
- [Pi Mai Mueang, Thailand Foundation](https://thailandfoundation.or.th/th/pi-mai-mueang-songkran-festival-of-northern-thailand/) — sand pagodas and long Lanna *tung* flags belong to Northern Thai New Year / Songkran, with the final celebration day on 15 April.  The shore chedi is therefore a respectful displaced-memory motif, not a Yi Peng event claim.

## Simplifications

- The scene combines Yi Peng lantern night with a Songkran sand chedi.  Its flag decoration follows the documented Lanna *tung* practice, while its timing is intentionally impossible in one literal festival night.
- Lantern paper is rendered opaque enough for a game-readable warm glow, though real saa paper, candle and oil lights vary by construction and weather.
- Road, vehicle, lamps and shore objects are scaled for a kitten-height path and postcard view.  No surveyed elevation, street-furniture placement or road markings are claimed beyond the supplied `site.json` / OpenStreetMap geometry.

## Dream inventions

- Chiang Mai has no sea.  The coast, submerged Highway 108 continuation, lit lamps in the water, red truck amid waves, jetty, tide pools and boats are deliberate dream-world inventions.
- Doi Suthep’s ridges descending into turquoise water, the pale sea sunset, and sea-level road ending are artistic inventions prompted by the project brief, not representations of real Chiang Mai geography.

## Model and game dimensions

- [Site export](site.json) and [city plan builder](../../lib/plan.py) supply the coordinate origin, incoming road centre lines, widths, building outlines and shore polyline. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Overture Maps](https://overturemaps.org/) and [Google Open Buildings](https://sites.research.google/open-buildings/).
- [Project brief](BRIEF.md) supplies the invented water level, slopes and limits. Heights at both edges are 0 m at 18 m inland, −2 m on the coast and −3.6 m at 14 m offshore. The wall follows the 30 cm depth line except for the pier opening.
- Two paved carriageways merge the five overlapping approach centre lines into a single southern continuation. The taper, lane widths below the join, lamppost spacing, stepping stones and all other object sizes are art direction in metres. No real road ends here.
- [World contract](../../WORLD.md) sets the kitten’s proportions, camera height, and performance limits. The five echo ridges, vegetation, local light colours and changing sky are procedural scenery. The original terrain grid is kept behind them.
