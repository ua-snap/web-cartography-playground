"""Builds the layers GeoServer holds itself: hillshade, highways, places and the label font.

Only needed once, or after the place names change. Needs rasterio, geopandas, Pillow and
fonttools with brotli. Run it from any folder, then run `npm run geoserver:setup`.
"""
import io
import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from shapely.geometry import Point

REPO = Path(__file__).resolve().parent.parent
DATA = REPO / '.geoserver/data'
STYLES = REPO / '.geoserver/app/data_dir/styles'  # where GeoServer looks for fonts
ALBERS = 'EPSG:3338'

HILLSHADE_URL = 'https://elevation.nationalmap.gov/arcgis/services/3DEPElevation/ImageServer/WMSServer'
ROADS_URL = 'https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/9/query'

# The area zeus's Alaska rasters cover, plus about 150 km.
WEST, NORTH = -980_000, 2_630_000
RESOLUTION = 100  # meters; about one image pixel on the demo page's maps
TILE = 2100  # pixels
TILES = 10  # each way
FLAT_GROUND = 242  # gray level of level ground; also fills the ocean


def fetch(url, params, retries=8):
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(f'{url}?{urllib.parse.urlencode(params)}', timeout=180) as response:
                return response.read()
        except OSError:  # USGS often returns gateway errors
            if attempt == retries - 1:
                raise
            time.sleep(3 * (attempt + 1))


def hillshade():
    size = TILE * TILES
    pixels = np.full((size, size), FLAT_GROUND, 'uint8')
    span = TILE * RESOLUTION

    def add_tile(column, row):
        west, north = WEST + column * span, NORTH - row * span
        data = fetch(HILLSHADE_URL, {
            'service': 'WMS', 'version': '1.3.0', 'request': 'GetMap',
            'layers': '3DEPElevation:Hillshade Multidirectional', 'styles': '',
            'format': 'image/png', 'transparent': 'true', 'crs': ALBERS,
            'bbox': f'{west},{north - span},{west + span},{north}',
            'width': TILE, 'height': TILE,
        })
        tile = np.array(Image.open(io.BytesIO(data)).convert('RGBA'))
        shade = np.where(tile[..., 3] > 0, tile[..., 0], FLAT_GROUND)
        pixels[row * TILE:(row + 1) * TILE, column * TILE:(column + 1) * TILE] = shade

    with ThreadPoolExecutor(4) as pool:
        tiles = [(column, row) for column in range(TILES) for row in range(TILES)]
        list(pool.map(lambda tile: add_tile(*tile), tiles))

    # GeoServer may be reading the current file, so swap the new one in when it's complete.
    unfinished = DATA / 'hillshade.new.tif'
    with rasterio.open(
        unfinished, 'w', driver='GTiff', width=size, height=size, count=1,
        dtype='uint8', crs=ALBERS, transform=from_origin(WEST, NORTH, RESOLUTION, RESOLUTION),
        tiled=True, blockxsize=512, blockysize=512, compress='deflate', predictor=2,
    ) as file:
        file.write(pixels, 1)
        file.build_overviews([2, 4, 8, 16, 32], Resampling.average)
    unfinished.replace(DATA / 'hillshade.tif')


def roads_and_places():
    roads = json.loads(fetch(ROADS_URL, {
        'where': "STATE='AK' AND TRANS_TYPE='HWY'", 'outFields': 'TRANS_TYPE', 'outSR': '4326',
        'maxAllowableOffset': '0.001', 'geometryPrecision': '4', 'f': 'geojson',
    }))
    roads = gpd.GeoDataFrame.from_features(roads['features'], crs=4326).to_crs(ALBERS)
    roads.to_file(DATA / 'base.gpkg', layer='roads', driver='GPKG')

    names, lats, lngs, ranks = zip(*json.loads((REPO / 'src/map/places.json').read_text()))
    places = gpd.GeoDataFrame(
        {'name': names, 'rank': ranks, 'priority': [1000 - 100 * rank for rank in ranks]},
        geometry=[Point(lng, lat) for lat, lng in zip(lats, lngs)], crs=4326,
    ).to_crs(ALBERS)
    places.to_file(DATA / 'base.gpkg', layer='places', driver='GPKG')


def font():
    """Java can't read the app's variable web font, so make plain Regular and Bold files."""
    files = REPO / 'node_modules/@fontsource-variable/source-sans-3/files'
    for name, weight, is_bold in (('Regular', 500, False), ('Bold', 700, True)):
        parts = []
        for subset in ('latin', 'latin-ext'):
            part = instantiateVariableFont(
                TTFont(files / f'source-sans-3-{subset}-wght-normal.woff2'), {'wght': weight}
            )
            part.flavor = None
            for table in ('GSUB', 'GPOS', 'GDEF'):
                if table in part:
                    del part[table]
            path = DATA / f'{subset}-{name}.ttf'
            part.save(path)
            parts.append(path)
        merged = Merger().merge([str(path) for path in parts])
        for path in parts:
            path.unlink()
        for name_id in (16, 17):
            merged['name'].removeNames(nameID=name_id)
        labels = {1: 'Source Sans 3', 2: name, 4: f'Source Sans 3 {name}', 6: f'SourceSans3-{name}'}
        for name_id, label in labels.items():
            merged['name'].removeNames(nameID=name_id)
            merged['name'].setName(label, name_id, 3, 1, 0x409)
            merged['name'].setName(label, name_id, 1, 0, 0)
        merged['OS/2'].usWeightClass = 700 if is_bold else 400
        merged['OS/2'].fsSelection = 0x20 if is_bold else 0x40
        merged['head'].macStyle = int(is_bold)
        merged.save(STYLES / f'SourceSans3-{name}.ttf')


if __name__ == '__main__':
    DATA.mkdir(parents=True, exist_ok=True)
    font()
    roads_and_places()
    hillshade()
    print(f'Wrote {DATA}')
