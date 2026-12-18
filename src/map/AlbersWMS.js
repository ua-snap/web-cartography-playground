import L from 'leaflet'
import { ALASKA_ALBERS } from './crs'

// WMS tiles whose extent is computed directly in Alaska Albers meters.
//
// Leaflet finds a tile's extent by converting its corners to latitude and longitude and
// back. At the widest zooms, corners can fall beyond the North Pole, where that round trip
// returns a different place and the tile comes back showing the wrong area.
export const AlbersWMS = L.TileLayer.WMS.extend({
  getTileUrl(coords) {
    const size = this.getTileSize()
    const scale = ALASKA_ALBERS.scale(coords.z)
    const topLeft = coords.scaleBy(size)
    const nw = ALASKA_ALBERS.transformation.untransform(topLeft, scale)
    const se = ALASKA_ALBERS.transformation.untransform(topLeft.add(size), scale)
    const bbox = [nw.x, se.y, se.x, nw.y].join(',')
    return this._url + L.Util.getParamString({ ...this.wmsParams, bbox }, this._url)
  },
})
