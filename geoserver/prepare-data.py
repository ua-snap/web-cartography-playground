"""Builds the layers GeoServer holds itself: hillshade, water, highways, places and the label font.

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
import shapely
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import shapes
from rasterio.transform import from_origin
from shapely.geometry import LineString, Point, Polygon, box, shape as to_shape

REPO = Path(__file__).resolve().parent.parent
DATA = REPO / '.geoserver/data'
STYLES = REPO / '.geoserver/app/data_dir/styles'  # where GeoServer looks for fonts
ALBERS = 'EPSG:3338'

HILLSHADE_URL = 'https://elevation.nationalmap.gov/arcgis/services/3DEPElevation/ImageServer/WMSServer'
ROADS_URL = 'https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/9/query'
ELEVATION_URL = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
HYDROGRAPHY_URL = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer'
NATURAL_EARTH_URL = 'https://gs.earthmaps.io/geoserver/wfs'

# The area zeus's Alaska rasters cover, plus about 150 km.
WEST, NORTH = -980_000, 2_630_000
RESOLUTION = 100  # meters; about one image pixel on the demo page's maps
TILE = 2100  # pixels
TILES = 10  # each way
SPAN = RESOLUTION * TILE * TILES  # meters
FLAT_GROUND = 242  # gray level of level ground; also fills the ocean


def fetch(url, params, retries=8, timeout=60):
    # Sent as a form, because long lists of ids don't fit in an address.
    data = urllib.parse.urlencode(params).encode() if 'objectIds' in params else None
    address = url if data else f'{url}?{urllib.parse.urlencode(params)}'
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(address, data, timeout=timeout) as response:
                return response.read()
        except OSError:  # USGS often returns gateway errors
            if attempt == retries - 1:
                raise
            time.sleep(min(3 * (attempt + 1), 10))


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


def hydrography(name, layer, where, batch_size=100):
    """Polygons from the USGS National Hydrography Dataset, in Albers.

    Every download is kept in .geoserver/data/usgs, so an interrupted run picks up where it
    left off. Delete that folder to get fresh data.
    """
    url = f'{HYDROGRAPHY_URL}/{layer}/query'
    folder = DATA / 'usgs'
    folder.mkdir(exist_ok=True)

    def saved(file_name, params, timeout):
        path = folder / file_name
        if not path.exists():
            result = fetch(url, {**params, 'f': 'json'}, retries=20, timeout=timeout)
            if 'error' in json.loads(result):
                raise RuntimeError(f'USGS: {result.decode()}')
            unfinished = path.with_suffix('.tmp')
            unfinished.write_bytes(result)
            unfinished.replace(path)
        return json.loads(path.read_text())

    ids = set()
    # Either side of the antimeridian
    for side, bounds in (('east', '-180,50,-129,73'), ('west', '171,50,180,73')):
        found = saved(f'{name}.ids-{side}.json', {
            'where': where, 'geometry': bounds, 'inSR': 4326,
            'geometryType': 'esriGeometryEnvelope', 'returnIdsOnly': 'true',
        }, timeout=60)
        ids.update(found['objectIds'] or [])
    ids = sorted(ids)

    def polygons(start):
        # These are answered within seconds or never, so give up quickly and ask again.
        found = saved(f'{name}.{start // batch_size}.json', {
            'objectIds': ','.join(map(str, ids[start:start + batch_size])), 'outSR': 3338,
            'maxAllowableOffset': 40, 'geometryPrecision': 0,
        }, timeout=15)
        for feature in found['features']:
            # Outer rings run clockwise, and islands counterclockwise.
            rings = [ring for ring in feature['geometry']['rings'] if len(ring) > 3]
            islands = [shapely.make_valid(Polygon(r)) for r in rings if shapely.is_ccw(LineString(r))]
            outer = [shapely.make_valid(Polygon(r)) for r in rings if not shapely.is_ccw(LineString(r))]
            yield shapely.union_all(outer).difference(shapely.union_all(islands))

    with ThreadPoolExecutor(4) as pool:
        batches = pool.map(lambda start: list(polygons(start)), range(0, len(ids), batch_size))
        return [polygon for batch in batches for polygon in batch]


def st_lawrence_island():
    """USGS hydrography leaves this island out, so trace it from their elevation data."""
    west, north, size = -890_000, 1_662_000, 440  # pixels per tile, 100 m each
    span = size * 100

    def outline(tile):
        x, y = west + tile[0] * span, north - tile[1] * span
        data = fetch(ELEVATION_URL, {
            'bbox': f'{x},{y - span},{x + span},{y}', 'bboxSR': 3338, 'imageSR': 3338,
            'size': f'{size},{size}', 'format': 'tiff', 'pixelType': 'F32', 'f': 'image',
        })
        with rasterio.open(io.BytesIO(data)) as file:
            land = file.read(1) > 0
        found = shapes(land.astype('uint8'), mask=land, transform=from_origin(x, y, 100, 100))
        return [to_shape(geometry) for geometry, _ in found]

    with ThreadPoolExecutor(4) as pool:
        tiles = [(column, row) for column in range(4) for row in range(3)]
        land = shapely.union_all([part for parts in pool.map(outline, tiles) for part in parts])
    return shapely.simplify(land, 100)  # smooths the pixels' corners


def split(shape, bounds, size=50_000):
    """Halves a shape until its pieces are small. They overlap so that no seams show."""
    west, south, east, north = bounds
    shape = shapely.intersection(shape, box(west - 100, south - 100, east + 100, north + 100))
    if shape.is_empty:
        return []
    if max(east - west, north - south) <= size:
        return [shape]
    if east - west > north - south:
        middle = (west + east) / 2
        halves = (west, south, middle, north), (middle, south, east, north)
    else:
        middle = (south + north) / 2
        halves = (west, south, east, middle), (west, middle, east, north)
    return [piece for half in halves for piece in split(shape, half, size)]


def ocean():
    """USGS hydrography near Alaska's shores and Natural Earth beyond them."""
    area = box(WEST, NORTH - SPAN, WEST + SPAN, NORTH)
    near = np.array(
        hydrography('sea', 9, 'FTYPE=445')
        + hydrography('bays', 9, 'FTYPE=312')
        + hydrography('estuaries', 12, 'FTYPE=493')
    )
    # The overlap closes the seams between USGS's mapping units.
    sea = shapely.union_all(shapely.buffer(near, 20, quad_segs=1, join_style='mitre'))
    # Whatever the sea surrounds is an island, except for slivers left along the seams.
    holes = shapely.polygons([ring for part in shapely.get_parts(sea) for ring in part.interiors])
    is_sliver = shapely.is_empty(shapely.buffer(holes, -25, quad_segs=1))
    islands = shapely.union_all(holes[~is_sliver])

    world = json.loads(fetch(NATURAL_EARTH_URL, {
        'service': 'WFS', 'version': '1.0.0', 'request': 'GetFeature',
        'typeName': 'natural_earth:ne_50m_ocean', 'outputFormat': 'application/json',
    }))
    world = gpd.GeoSeries([to_shape(f['geometry']) for f in world['features']], crs=4326).make_valid()
    world = world.clip(box(-180, 50, -120, 78)).to_crs(ALBERS).buffer(0).union_all().intersection(area)
    # Natural Earth is only accurate to a few kilometers, so keep it off the shores USGS maps.
    shores = shapely.union_all(shapely.buffer(shapely.simplify(near, 1000), 16_000, quad_segs=2))
    offshore = world.buffer(-4000, quad_segs=2)

    island = st_lawrence_island()
    around_island = island.buffer(8000)

    # Natural Earth lacks many small islands, so it mustn't cover the ones USGS maps.
    beyond = shapely.union_all([world.difference(shores), offshore, around_island])
    beyond = beyond.difference(shapely.union_all([islands, island]))
    # Apart from the island's lagoons, small pieces are bits of Natural Earth's inlets that lie
    # across the rivers and lakes USGS maps there.
    parts = shapely.get_parts(beyond)
    beyond = parts[(shapely.area(parts) > 1e9) | shapely.intersects(parts, around_island)]
    return shapely.union_all([sea, *holes[is_sliver], *beyond]).intersection(area)


def tidal_rivers(sea, rivers):
    """The arms of the sea that are less than 2 km wide and lead to a river.

    USGS counts rivers as sea as far up as the tide goes, which on the Kuskokwim is past Bethel.
    """
    # Shrinking the sea by 1 km and growing it back loses the narrow parts.
    core = shapely.buffer(shapely.simplify(sea, 60), -1000, quad_segs=4)
    narrow = shapely.get_parts(sea.difference(shapely.buffer(core, 1080, quad_segs=4)))
    touching = shapely.STRtree(rivers).query(narrow, 'intersects')[0]
    return list(narrow[np.unique(touching)])


def water():
    """The sea, lakes of at least 0.25 km², and rivers wide enough to have banks."""
    sea = ocean()
    rivers = hydrography('rivers', 9, 'FTYPE=460', batch_size=400)
    tidal = tidal_rivers(sea, rivers)
    sea = sea.difference(shapely.union_all(tidal))
    parts = {
        # Small pieces draw much faster than one huge polygon.
        'sea': split(sea, (WEST, NORTH - SPAN, WEST + SPAN, NORTH)),
        'lake': hydrography('lakes', 12, 'FTYPE=390 AND AREASQKM>=0.25', batch_size=1000),
        'river': rivers + tidal,
    }
    polygons = gpd.GeoDataFrame(
        [(kind, polygon.area / 1e6, polygon) for kind, part in parts.items() for polygon in part],
        columns=['kind', 'km2', 'geometry'], crs=ALBERS,
    ).explode()
    polygons = polygons[polygons.geom_type == 'Polygon']
    polygons.to_file(DATA / 'base.gpkg', layer='water', driver='GPKG')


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
    water()
    hillshade()
    print(f'Wrote {DATA}')
