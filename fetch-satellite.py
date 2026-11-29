import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from PIL import Image

# Kepsut / Kasapzade bounds matching drive.mjs origin (39.68605, 28.15718)
ORIGIN_LAT = 39.68605
ORIGIN_LON = 28.15718
MIN_LAT = 39.6818
MAX_LAT = 39.6903
MIN_LON = 28.1505
MAX_LON = 28.1635
ZOOM = 18

TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
OUT_IMG = os.path.join("source", "kepsut-satellite.jpg")
OUT_META = os.path.join("source", "kepsut-satellite.json")


def latlon_to_tile(lat, lon, z):
    lat_rad = math.radians(lat)
    n = 2.0 ** z
    x = int((lon + 180.0) / 360.0 * n)
    y = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return x, y


def tile_to_latlon(x, y, z):
    n = 2.0 ** z
    lon = x / n * 360.0 - 180.0
    lat_rad = math.atan(math.sinh(math.pi * (1.0 - 2.0 * y / n)))
    lat = math.degrees(lat_rad)
    return lat, lon


def fetch_tile(args):
    x, y, z = args
    url = TILE_URL.format(z=z, y=y, x=x)
    req = urllib.request.Request(url, headers={"User-Agent": "KepsutDriveMap/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = resp.read()
    return x, y, Image.open(BytesIO(data)).convert("RGB")


def main():
    x0, y0 = latlon_to_tile(MAX_LAT, MIN_LON, ZOOM)
    x1, y1 = latlon_to_tile(MIN_LAT, MAX_LON, ZOOM)
    cols = x1 - x0 + 1
    rows = y1 - y0 + 1
    print(f"Downloading {cols}x{rows} = {cols * rows} tiles at zoom {ZOOM}...")

    tasks = [(x, y, ZOOM) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    mosaic = Image.new("RGB", (cols * 256, rows * 256))

    with ThreadPoolExecutor(max_workers=8) as pool:
        for x, y, img in pool.map(fetch_tile, tasks):
            mosaic.paste(img, ((x - x0) * 256, (y - y0) * 256))

    # Resize to a crisp WebGL-friendly 4096-max dimension while preserving aspect
    max_dim = 4096
    w, h = mosaic.size
    if max(w, h) > max_dim:
        scale = max_dim / max(w, h)
        mosaic = mosaic.resize((int(round(w * scale)), int(round(h * scale))), Image.LANCZOS)

    os.makedirs("source", exist_ok=True)
    mosaic.save(OUT_IMG, "JPEG", quality=88, optimize=True)

    north_lat, west_lon = tile_to_latlon(x0, y0, ZOOM)
    south_lat, east_lon = tile_to_latlon(x1 + 1, y1 + 1, ZOOM)

    lon_scale = 111320.0 * math.cos(math.radians(ORIGIN_LAT))
    west_x = (west_lon - ORIGIN_LON) * lon_scale
    east_x = (east_lon - ORIGIN_LON) * lon_scale
    north_z = (ORIGIN_LAT - north_lat) * 111320.0
    south_z = (ORIGIN_LAT - south_lat) * 111320.0

    meta = {
        "zoom": ZOOM,
        "widthPx": mosaic.size[0],
        "heightPx": mosaic.size[1],
        "westLon": west_lon,
        "eastLon": east_lon,
        "northLat": north_lat,
        "southLat": south_lat,
        "westX": west_x,
        "eastX": east_x,
        "northZ": north_z,
        "southZ": south_z,
        "widthMeters": east_x - west_x,
        "heightMeters": south_z - north_z,
        "centerX": (west_x + east_x) / 2.0,
        "centerZ": (north_z + south_z) / 2.0,
    }
    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print("Saved:", OUT_IMG, mosaic.size, "meters:", round(meta["widthMeters"], 1), "x", round(meta["heightMeters"], 1))


if __name__ == "__main__":
    main()
