"""The mountain west of city/satellite.jpg, from the same pass of the same satellite: city/satellite-west.jpg.

  uv run --no-project --with rasterio --with numpy --with pillow python -I city/tools/satellite-west.py city

satellite.jpg ends nine kilometres from the old city, in the middle of Doi Pui; whoever flies over the ridge sees what lies behind it. This reads
only that strip (some 2 MB) from the public bucket of the Registry of Open Data on AWS and brings it to the colours of satellite.jpg,
measured where both lie over each other. Contains modified Copernicus Sentinel data 2026; the notice in NOTICE.md holds for both."""
import json, math, os, sys
import numpy as np
import rasterio
from PIL import Image
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import from_bounds

folder = sys.argv[1]; os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_TIMEOUT="60", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="1")
LAT, LON = 18.7883, 98.9859; KX, KZ = 111320 * math.cos(math.radians(LAT)), 110640
about = json.load(open(os.path.join(folder, "satellite.json"))); SCENE, (EAST, SOUTH) = about["source"], about["moved"]
BOX, DOT, OVER = (-16000, -9800, -7000, 6400), 25, -7000   # west, north, east, south; metres in a dot; both pictures know the ground from -9000 to here
_, tile, day = SCENE.split("_")[:3]; url = f"/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{int(tile[:2])}/{tile[2]}/{tile[3:]}/{day[:4]}/{int(day[4:6])}/{SCENE}/"
x0, z0, x1, z1 = BOX; W, H = (x1 - x0) // DOT, (z1 - z0) // DOT; to = Affine(DOT / KX, 0, LON + (x0 + EAST) / KX, 0, -DOT / KZ, LAT - (z0 + SOUTH) / KZ); c = np.zeros((3, H, W), "f4")
for i, band in enumerate(("B04", "B03", "B02")):
    with rasterio.open(url + band + ".tif", OVERVIEW_LEVEL=0) as r:
        a = transform_bounds("EPSG:4326", r.crs, LON + x0 / KX, LAT - z1 / KZ, LON + x1 / KX, LAT - z0 / KZ); part = from_bounds(a[0] - 200, a[1] - 200, a[2] + 200, a[3] + 200, r.transform).round_offsets().round_lengths()
        reproject(r.read(1, window=part).astype("f4"), c[i], src_transform=r.window_transform(part), src_crs=r.crs, dst_transform=to, dst_crs="EPSG:4326", resampling=Resampling.average if DOT > 20 else Resampling.cubic)
c /= 1e4; print("empty", float((c.min(0) <= 0).mean()))
near = np.asarray(Image.open(os.path.join(folder, "satellite.jpg")).convert("RGB")).astype("f4"); k = about["metres"]; X = x0 + (np.arange(W) + .5) * DOT; Z = z0 + (np.arange(H) + .5) * DOT
cols, rows = np.where((X > -8950) & (X < OVER))[0], np.where((Z > -8950))[0]; n = int(DOT // k)   # the mean of the dots that lie in one of ours
u, v = ((X[cols] + 9000) / k).astype(int), ((Z[rows] + 9000) / k).astype(int); goal = np.mean([near[np.ix_(np.clip(v + b, 0, near.shape[0] - 1), np.clip(u + a, 0, near.shape[1] - 1))] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0).transpose(2, 0, 1)
have = c[:, rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]; out = np.zeros_like(c)
for i in range(3):   # a curve from the light of the scene to the colour of the picture, by equal shares of the dots
    q = np.linspace(0, 100, 129); a, b = np.percentile(have[i], q), np.percentile(goal[i], q); a = np.maximum.accumulate(a + np.arange(129) * 1e-9); out[i] = np.interp(c[i], a, b)
    print("RGB"[i], "mean off by", round(float(np.abs(out[i][rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] - goal[i]).mean()), 2), "of 255")
im = Image.fromarray((out + .5).clip(0, 255).astype("u1").transpose(1, 2, 0)); name = os.path.join(folder, "satellite-west.jpg")
im.save(name, quality=84, optimize=True, progressive=True, comment="Contains modified Copernicus Sentinel data 2026"); about["west"] = dict(file="satellite-west.jpg", box=list(BOX), metres=DOT)
json.dump(about, open(os.path.join(folder, "satellite.json"), "w"), indent=1, ensure_ascii=False); print(im.size, os.path.getsize(name), "bytes")
