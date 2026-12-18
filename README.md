# Cartography

Vue 3 + Leaflet experiment: climate model rasters layered between USGS National Map
context layers.

## The layer stack

Top to bottom, drawn in Alaska Albers (EPSG:3338):

| Layer | Source |
|---|---|
| Place names | SNAP's community list for Alaska and western Canada, trimmed into `src/map/places.json` |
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

The map shows `MAX_TEMPERATURE`, an experimental coverage from the
[cmip6_prebaked_thresholds](https://github.com/ua-snap/ardac/tree/cmip6_prebaked_thresholds)
branch of ARDAC. To show another raster, such as `PERMAFROST`, change `raster` in
`src/App.vue`.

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
