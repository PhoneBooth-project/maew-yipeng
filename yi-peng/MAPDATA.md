# The map: download it again, or make another town

Everything comes from the public repo `laris-co/chiang-mai-traffic-wasm` (folder `tools/`). Run the commands in a clone of it.
They fetch about 450 MB into `raw/`, which git ignores. Needs only `uv`.

```bash
# 1  OpenStreetMap: all of Thailand, then roads, water and green of one area
curl -L -o raw/thailand-latest.osm.pbf https://download.geofabrik.de/asia/thailand/thailand-latest.osm.pbf
uv run --no-project --with osmium python -I tools/cut-osm.py raw/thailand-latest.osm.pbf 18.750 98.936 18.850 99.037 raw/

# 2  building outlines from Overture Maps (order here: west, south, east, north)
uvx overturemaps download --bbox=98.936,18.750,99.037,18.850 -f geojson --type=building -o raw/overture.geojson

# 3  building heights from Google Open Buildings 2.5D Temporal, year 2023
uv run --no-project --with rasterio --with numpy python -I tools/heights.py 18.750 98.936 18.850 99.037 raw/

# 4  pack both for the browser
uv run --no-project --with shapely python -I tools/make-city.py raw/ web/city.json 18.750 98.936 18.850 99.037
uv run --no-project --with shapely --with numpy --with rasterio python -I tools/make-buildings.py raw/ web/buildings.bin 18.750 98.936 18.850 99.037
```

The four numbers are south, west, north, east. For another town also change `LAT, LON` in `make-city.py` and `make-buildings.py`,
and the tile list in `heights.py` (it holds UTM zone 47 north, that is northern Thailand).

How tall is a building? The height Overture gives, or its floors times 3.2 m; else the middle value of Google's height picture
inside the outline; else 4.5 m, marked as assumed. For Chiang Mai: 117,289 buildings, of which 1,210 with a given height, 107,838
estimated by Google from satellite pictures and 8,241 assumed. Estimates, not measurements.

Credit to show wherever the map is seen: © OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings (ODbL).
