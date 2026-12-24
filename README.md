# Web cartography playground

Vue 3 + Leaflet experiment: climate model rasters layered between USGS National Map
context layers.

The page shows the same map twice for comparison: an interactive Leaflet version and a
flattened image.

## The layer stack

Top to bottom:

| Layer | Source |
|---|---|
| Place names | SNAP's community list for Alaska and western Canada, trimmed into `src/map/places.json` |
| Roads | USGS National Map transportation service, fetched as GeoJSON |
| Climate raster | WMS from SNAP's Rasdaman server, multiplied onto the hillshade |
| Hillshade | WMS from the USGS 3D Elevation Program |

The interactive map uses Alaska Albers (EPSG:3338) because that is how the rasters are
stored, so Rasdaman doesn't have to reproject them (see below). USGS's ready-made
basemap tiles come only in Web Mercator, so they can't be used here.

Raster definitions (WMS layer, style, model, scenario, legend) are in
`src/map/rasters.js`. The colors are set by the style on the server; the legend copies
them.

The map shows `MAX_TEMPERATURE`, an experimental coverage from the
[cmip6_prebaked_thresholds](https://github.com/ua-snap/ardac/tree/cmip6_prebaked_thresholds)
branch of ARDAC. To show another raster, such as `PERMAFROST`, change `raster` in
`src/map/staticMaps.js` and redraw the image.

## Flattened maps

`npm run render-maps` draws each map in `src/map/staticMaps.js` into `public/maps/`, with
the same sources and label placement as the interactive map. Run it after changing the
raster, the view or the styling. The images are Web Mercator, which needs two corrections,
both in `scripts/render-maps.js`:

- **Raster:** Rasdaman rotates these coverages the wrong way when it reprojects them, so
  the raster is stitched together from 16 km pieces to keep the error small. This is a
  Rasdaman bug that affects coverages stored with Y before X (`gridOrder` in the ingest
  recipe), seen in version 10.4.7. Coverages stored with X before Y come out right.
- **Hillshade:** USGS measures slopes in stretched Web Mercator meters, which makes hills
  look flat, so the shadows are deepened to match Alaska Albers.

## Run locally

Needs Node 20.19+ or 22.12+ (`.nvmrc` selects 24).

```bash
nvm use
npm install
npm run dev
```

Then open http://localhost:5173.

## Place names

`npm run update-places` refreshes `src/map/places.json` from
https://earthmaps.io/places/communities. The list says nothing about a place's size, so
`scripts/place-ranks.json` names the towns that appear first; edit it and rerun the
script to change them. `src/map/placeLabels.js` fits in the rest wherever there's room.

## GeoServer prototype

`geoserver.html` draws 28 finished maps of any place the climate data covers (not Southeast
Alaska), each from a single request. The historical baseline is always the left column,
followed by a column for each scenario. Maps are 60 miles across; change `MILES_ACROSS` in
`geoserver/demo.js` to zoom. The hillshade is stored at 100 m, so it softens if you zoom in
much closer.

GeoServer asks zeus for the climate raster in Alaska Albers, warps it to Web Mercator itself
(so Rasdaman's reprojection bug doesn't apply), multiplies the hillshade over it, then draws
the water, roads and names on top. The climate data stays in zeus.

The sea is solid, and the climate data shows through lakes and rivers at half strength. That
changes the colors, so under water they don't match a legend exactly. Water is gray because
blue means cool on these maps. The shorelines, lakes and rivers come from the USGS National
Hydrography Dataset, with Natural Earth for open sea and other countries. Lakes smaller than 1
km² and rivers too narrow to have two mapped banks are left out. King Island is missing from
the USGS data, so only its name shows. USGS counts rivers as sea as far up as the tide goes
(past Bethel on the Kuskokwim), so arms of the sea less than 2 km wide that lead to a river
count as river here.

```bash
npm run geoserver
```

With that running, `npm run dev` and open <http://localhost:5173/geoserver.html>.

To set it up from scratch (Java 17 or 21):

1. Unzip [GeoServer 3.0.3](https://geoserver.org/release/stable/) ("platform independent
   binary") into `.geoserver/app`.
2. Run `python geoserver/prepare-data.py` for the hillshade, water, roads, places
   and font. If USGS stops answering, run it again: water downloads pick up where they left off.
3. Start GeoServer, then run `npm run geoserver:setup`. Run this again after changing a
   style or `geoserver/slices.js`.

What to know before doing this in production:

- **Each slice is its own store**, with a small capabilities file that has the slice in its
  GetMap address. Don't use GeoServer's "vendor parameters" for this: in 3.0.3, slices of
  one coverage requested at the same time come back swapped, with no error.
- **Don't connect GeoServer to zeus's own capabilities.** They are 138 MB and are downloaded
  again every time a layer is saved.
- **Zeus needs `TRANSPARENT=TRUE`.** Without it, requests fail with a 500. GeoServer takes
  care of this when other layers are drawn on top, but not when a raster is requested alone.
- **GeoServer's scale bar is wrong here.** It ignores both the Web Mercator stretch and the
  doubled resolution, so it isn't used.

## License

The code is [MIT licensed](LICENSE). The map data comes from the sources above and has its own
terms.
