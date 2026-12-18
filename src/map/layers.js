import L from 'leaflet'
import { AlbersWMS } from './AlbersWMS'
import { HILLSHADE, USGS_CREDIT, fetchRoads, isHighway, rasterSource } from './sources'

// The sandwich, bottom to top. The raster pane is multiplied onto the hillshade (see
// MapView.vue), so terrain stays visible through the data.
export const PANES = {
  hillshade: 200,
  raster: 300,
  roads: 400,
  places: 500,
}

export function hillshadeLayer() {
  return new AlbersWMS(HILLSHADE.url, {
    ...HILLSHADE.params,
    pane: 'hillshade',
    // Asks for twice the pixels on high-density screens.
    detectRetina: true,
    tileSize: 512,
    attribution: USGS_CREDIT,
  })
}

// `raster` is an entry from rasters.js.
export function rasterLayer(raster) {
  const { url, params } = rasterSource(raster)
  return new AlbersWMS(url, {
    ...params,
    pane: 'raster',
    tileSize: 512,
    attribution: raster.attribution,
  })
}

// Minor roads are hidden until this zoom; the CSS class does the hiding.
export const MINOR_ROADS_ZOOM = 4

export async function roadsLayer() {
  const data = await fetchRoads()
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
