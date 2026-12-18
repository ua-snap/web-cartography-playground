import L from 'leaflet'
import { AlbersWMS } from './AlbersWMS'

// The sandwich, bottom to top. The raster pane is multiplied onto the hillshade (see
// MapView.vue), so terrain stays visible through the data.
export const PANES = {
  hillshade: 200,
  raster: 300,
  roads: 400,
  places: 500,
}

const HILLSHADE_URL =
  'https://elevation.nationalmap.gov/arcgis/services/3DEPElevation/ImageServer/WMSServer'
const RASDAMAN_URL = 'https://zeus.snap.uaf.edu/rasdaman/ows'
const ROADS_URL =
  'https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/9/query'

export function hillshadeLayer() {
  return new AlbersWMS(HILLSHADE_URL, {
    pane: 'hillshade',
    version: '1.3.0',
    layers: '3DEPElevation:Hillshade Multidirectional',
    // PNG, because areas without elevation data (open ocean) come back black in JPEG.
    format: 'image/png',
    transparent: true,
    // Asks for twice the pixels on high-density screens.
    detectRetina: true,
    tileSize: 512,
    attribution:
      'Terrain, roads: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>',
  })
}

// `raster` is an entry from rasters.js.
export function rasterLayer(raster) {
  return new AlbersWMS(RASDAMAN_URL, {
    pane: 'raster',
    version: '1.3.0',
    layers: raster.wmsLayer,
    styles: raster.style,
    format: 'image/png',
    transparent: true,
    tileSize: 512,
    attribution: raster.attribution,
    ...raster.dimensions,
  })
}

const isHighway = (feature) => feature.properties.TRANS_TYPE === 'HWY'

// Minor roads are hidden until this zoom; the CSS class does the hiding.
export const MINOR_ROADS_ZOOM = 4

export async function roadsLayer() {
  const query = new URLSearchParams({
    where: "STATE='AK' AND TRANS_TYPE IN ('HWY','ROAD')",
    outFields: 'TRANS_TYPE',
    outSR: '4326',
    maxAllowableOffset: '0.001',
    geometryPrecision: '4',
    f: 'geojson',
  })
  const response = await fetch(`${ROADS_URL}?${query}`)
  if (!response.ok) throw new Error(`Roads request failed: ${response.status}`)
  const data = await response.json()
  // ArcGIS reports errors with a 200 status.
  if (!data.features) throw new Error(data.error?.message ?? 'Roads response had no features')

  const lines = (part) =>
    L.geoJSON(data, {
      pane: 'roads',
      interactive: false,
      style: (feature) => ({
        className: `road road-${part} ${isHighway(feature) ? 'road-highway' : 'road-minor'}`,
      }),
    })
  return L.layerGroup([lines('casing'), lines('line')])
}
