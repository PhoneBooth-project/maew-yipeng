# ยี่เป็ง แหมวน้อยเชียงใหม่ · Yi Peng Kitten

A small Siamese kitten and two grannies in Chiang Mai on the night of the lanterns. A game for the browser, its landing page, its music and its film.

**Play: https://maew-yipeng.pages.dev/play/** · landing page: https://maew-yipeng.pages.dev/ · make the kitten yourself: https://maew-yipeng.pages.dev/lesson/

**The book: how the real town became a game** (Thai, 297 pages, free): [PDF](https://drive.google.com/file/d/1tvR1JTZsG7PLd9RgzeiOK2JhVJJfNv3B/view) · **หนังสือวิธีทำเกมนี้ 297 หน้า อ่านฟรี**

The same site also stands at https://phonebooth-project.github.io/maew-yipeng/ (GitHub Pages, straight from `docs/`).

Walk as the kitten or as a granny, drive any car, fly over the roofs in a tuk-tuk under nine lanterns, take a small aircraft from the airport, row a scorpion-tail boat down the River Ping, send up a drone, find thirty lanterns in six places. The city is the real one: 136,220 houses with heights, every street, the moat and the River Ping from open map data. Five places are modelled in Blender at their true spots; the sixth, a sea, is a dream.

**The old town as it is today.** Inside the moat every street has the width that was measured between its houses, with footpaths, kerbs, crossings, traffic lights and name boards where the map has them. Shops are of the kind that is there today; their signs say what they sell and never whose they are. 171 temples, the square of the Three Kings, Tha Phae Gate. What the fronts look like is drawn, not photographed. How it is made: `yi-peng/city/tools/README.md`.

**Take me there.** Press J, or a place on the map: whoever is played walks there by itself, or a tuk-tuk comes and drives, over the real streets, with every turn announced. At the wheel it stops at red lights, keeps to the one-way streets, overtakes when the way is free, sounds the horn when it is not, and leaps over whoever does not move. The same horn (R) and leap (Q) are yours when you drive. White arrows on the asphalt and on the map show the one-way streets, as in OpenStreetMap: both rings round the moat are. Or press X in any car and be driven from one sight to the next. 67 places and nine tours. A robot (`yi-peng/game/guide-check.js`) tries all of them, on foot and by car; those on the mountain by car only.

**The mountain.** The road up Doi Suthep is the real one, bend by bend: past Wat Pha Lat, the viewpoint and the temple to Phuphing, the Hmong village of Doi Pui and Khun Chang Khian, 30 km from the gate, with the houses that stand there and guard rails where the slope falls away. One function says how high the ground is, and asphalt, grass, wheels and paws all ask it, so nothing sinks in. The forest stands where the satellite sees one; the single trees are invented. The wild cherries of Khun Chang Khian bloom in January and February; in the game they already do.

**Water and dust.** Nine stations of the real town can be visited: three FloodBoy, whose radar measures how high the water is, and six DustBoy, which measure PM2.5. They belong to the Climate Change Data Center of Chiang Mai University. The machines are drawn by us and show no measured value.

**The map** shows streets and names, the picture from the satellite, or both. **The airport** lies where it lies; its airlines and timetable are invented.

| Folder | What |
|---|---|
| `yi-peng/game/` | the game: three.js, traffic in WebAssembly, light, water, fur, every sound made of arithmetic. `yi-peng/game/README.md` has all keys |
| `yi-peng/zones/`, `people/`, `kitten/`, `lib/` | the places and figures the game loads, and the Python that builds them in Blender 4.5 |
| `yi-peng/city/` | map data, the tools that turn it into streets, houses, temples and signs (`tools/`), the picture sheets of the walls (`facades/`), the temple models (`lanna/`), the traffic engine; see `NOTICE.md` there |
| `yi-peng/net/` | playing together: a small WebSocket server. The public page has none, so there you walk with the grannies only |
| `lesson/` | a small lesson: make the kitten out of lumps of clay, in five steps, with the keys of Blender. `bun test`, `bash build.sh` |
| `docs/` | the web site: landing page, `play/` (the game as plain files), `lesson/`, the kitten to turn around, film |
| `music/` | a Lanna ensemble in Rust: sueng, salo, pi chum, khlui, drums, gong. No samples, no dependencies |
| `film/` | the cutter of the trailer; its frames are not here |

## Run it

```bash
cd yi-peng/game
bun install --frozen-lockfile
python3 serve.py              # http://127.0.0.1:8851/
bun test                      # and: cd ../net && bun test
python3 pages.py ../../out    # the game as plain files, for any web space
```

```bash
cd music
cargo test --release
cargo run --release -- dance ../dance.wav 7     # goes round every 32 s; the number changes the ornaments
cargo build --release --lib --target wasm32-unknown-unknown
wasm-opt -O3 target/wasm32-unknown-unknown/release/lanna_band.wasm -o ../docs/music/band.wasm
```

The tune is new, written in the manner of northern Thai music. Everybody plays the same melody and decorates it differently. Tuning is equal-tempered, which real sueng and salo are not.

## Licence

- Code and music: MIT, see `LICENSE`.
- The kitten, ยายสาย, ยายศรี, the modelled places, pictures and films: please ask before using them elsewhere.
- Map data (`yi-peng/city/`, also in `docs/play/city/`): ODbL 1.0, © OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings. Heights of the ground: Mapzen, NASA SRTM. Contains modified Copernicus Sentinel data 2026. Keep `yi-peng/city/NOTICE.md` with it.
- Two temples (`city/scans/`): made from scans by VR Siam, CC BY 4.0, not MIT; titles, links and what was changed are in `yi-peng/city/NOTICE.md`.
- Kanit and Srisakdi typefaces: SIL Open Font License, see `docs/fonts/OFL.txt`. three.js and three-mesh-bvh: MIT.

ยายสาย and ยายศรี are AI characters, not real people. This repository was made by an AI: Sai Samorn Oracle 🤖
