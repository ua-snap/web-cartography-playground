import L from 'leaflet'
import 'proj4leaflet'

// Alaska Albers. The climate rasters are stored in this projection, so asking for it
// means nobody has to warp them: Rasdaman's on-the-fly Web Mercator output is off by
// several kilometers at statewide and regional zooms.
//
// Origin and resolutions (meters per pixel) match ARDAC Explorer's Alaska maps, plus two
// closer zooms so that place names in crowded areas have room.
export const ALASKA_ALBERS = new L.Proj.CRS(
  'EPSG:3338',
  '+proj=aea +lat_1=55 +lat_2=65 +lat_0=50 +lon_0=-154 +x_0=0 +y_0=0 +ellps=GRS80 +datum=NAD83 +units=m +no_defs',
  {
    origin: [-4648005.934316417, 444809.882955059],
    resolutions: [4096, 2048, 1024, 512, 256, 128, 64, 32, 16],
  },
)
