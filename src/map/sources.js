// Where the map's data comes from. Nothing here depends on Leaflet or the browser, so the
// interactive map and scripts/render-maps.js share it.

export const HILLSHADE = {
  url: 'https://elevation.nationalmap.gov/arcgis/services/3DEPElevation/ImageServer/WMSServer',
  params: {
    version: '1.3.0',
    layers: '3DEPElevation:Hillshade Multidirectional',
    // PNG, because areas without elevation data (open ocean) come back black in JPEG.
    format: 'image/png',
    transparent: true,
  },
}

// `raster` is an entry from rasters.js.
export const rasterSource = (raster) => ({
  url: 'https://zeus.snap.uaf.edu/rasdaman/ows',
  params: {
    version: '1.3.0',
    layers: raster.wmsLayer,
    styles: raster.style,
    format: 'image/png',
    transparent: true,
    ...raster.dimensions,
  },
})

export const USGS_CREDIT =
  'Terrain, roads: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>'
export const PLACES_CREDIT =
  'Places: <a href="https://earthmaps.io/places/communities">SNAP</a>'

const ROADS_URL =
  'https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/9/query'

export const isHighway = (feature) => feature.properties.TRANS_TYPE === 'HWY'

// Alaska's roads as GeoJSON, optionally only those touching [west, south, east, north].
export async function fetchRoads(bounds) {
  const query = new URLSearchParams({
    where: "STATE='AK' AND TRANS_TYPE IN ('HWY','ROAD')",
    outFields: 'TRANS_TYPE',
    outSR: '4326',
    maxAllowableOffset: '0.001',
    geometryPrecision: '4',
    f: 'geojson',
    ...(bounds && {
      geometry: bounds.join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
    }),
  })
  const response = await fetch(`${ROADS_URL}?${query}`)
  if (!response.ok) throw new Error(`Roads request failed: ${response.status}`)
  const data = await response.json()
  // ArcGIS reports errors with a 200 status.
  if (!data.features) throw new Error(data.error?.message ?? 'Roads response had no features')
  return data
}
