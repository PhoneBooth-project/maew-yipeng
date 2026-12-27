# From the map to the game: the town of today

The two files of the whole city, `city.json` and `buildings.bin`, are made by the public tools in laris-co/chiang-mai-traffic-wasm (see `../../MAPDATA.md`). What stands here goes on from there.

```bash
# everything OpenStreetMap knows in and around the moat, one answer of the Overpass API (about 10 MB)
curl -A map-reader/1.0 --data-urlencode 'data=[out:json][timeout:170];(node(18.7795,98.9765,18.7975,98.9955)[~"."~"."];way(18.7795,98.9765,18.7975,98.9955);relation(18.7795,98.9765,18.7975,98.9955)[~"building|type|natural|amenity"~"."];);out body geom;' \
  https://overpass-api.de/api/interpreter -o osm-old-town.json

U="uv run --no-project --with shapely --with numpy --with pillow python -I"
$U city/tools/clear-streets.py <folder with city.json and buildings.bin of the public tools> <new folder> game/shut-streets.json   # streets as wide as they are, no house on a street
$U city/tools/oldtown.py osm-old-town.json <new folder> world.json city/oldtown.json                          # carriageways, footpaths, kerbs, paint, crossings, signals, yards, town wall
```

| file | what it does |
|---|---|
| `citydata.py` | reads and writes `city.json` and `buildings.bin` |
| `clear-streets.py` | measures the room between the houses along every small street, moves its line into the middle, writes its width as `w`, cuts back houses that reach into it |
| `oldtown.py` | makes the ground of the old town as polygons and lines; `game/oldtown.js` draws them |

**From the map:** the lines and names of all streets, lanes, one-way streets, turning lanes, marked crossings, signals, footways, yards, temple grounds, lawns, trees, lamps, the remains of the town wall.
**Measured:** the width of small streets, from the houses on both sides.
**Assumed:** the width of footpaths (2.0 m beside primary and secondary streets, 1.7 m beside tertiary ones), the colours of the kerbs (red and white near corners of main streets, yellow and white along the moat),
where dashes begin, the height of the wall ruins.

Data © OpenStreetMap contributors, ODbL 1.0; see `../NOTICE.md`.

## Places that share the ground of the town

`world.json` gives every modelled place a rectangle `cut`. Two of them inside the moat, the walking street and Tha Phae, have more:
`own` (only there do their things stand; everywhere else in `cut` the houses, trees and temples of the map come in), `floor` (what the
model paves itself), and `busy` with `busy_width` (the middle of a street full of stalls: no posts, no trees). The two models were cut
down to what the map cannot know with `zones/today.py`; the whole ones are in commit 89c6b69.

## The walls

`city/facades/build.py` renders 64 pictures of walls and shops, by day and after dark, with a mask of the plaster and a picture of the depth; `split.py` makes the files for
the browser. `game/house-plan.js` decides which picture a unit of a wall shows, `game/houses.js` draws it. On a computer the shader follows the line of sight into the depth
picture, so that a shop is a room and not a painted wall; phones (`?lite=1`) show the flat pictures at half the size.
