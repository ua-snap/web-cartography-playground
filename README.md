# Cartography

Vue 3 + Leaflet experiment: climate model rasters layered between USGS National Map
context layers.

## The layer stack

Top to bottom, drawn in Alaska Albers (EPSG:3338):

| Layer | Source |
|---|---|
| Place names | `src/map/places.json`: names and coordinates from USGS Geographic Names, with a hand-picked `minZoom` for each |
| Roads | USGS National Map transportation service, fetched as GeoJSON |
| Climate raster | WMS from SNAP's Rasdaman server, multiplied onto the hillshade |
| Hillshade | WMS from the USGS 3D Elevation Program |

The map uses Alaska Albers because that is how the rasters are stored. Rasdaman can
reproject them to Web Mercator, but the result is off by several kilometers at these
zooms. USGS's ready-made basemap tiles come only in Web Mercator, so they can't be used
here.

Raster definitions (WMS layer, style, model, scenario, legend) are in
`src/map/rasters.js`. The colors are set by the style on the server; the legend copies
them.

## Run locally

Needs Node 20.19+ or 22.12+ (`.nvmrc` selects 24).

```bash
nvm use
npm install
npm run dev
```

Then open http://localhost:5173.
