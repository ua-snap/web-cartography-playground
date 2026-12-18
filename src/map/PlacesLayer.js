import L from 'leaflet'
import places from './places.json'
import { createPlaceLabels, loadLabelFonts } from './placeLabels'

// Place names, drawn only where they're in view.
export const PlacesLayer = L.Layer.extend({
  options: {
    pane: 'places',
    attribution: 'Places: <a href="https://earthmaps.io/places/communities">SNAP</a>',
  },

  onAdd(map) {
    this._markers = new Map()
    loadLabelFonts().then(() => {
      if (!this._map) return // removed while loading
      this._labelsAt = createPlaceLabels(places, {
        project: (lat, lng, zoom) => map.project([lat, lng], zoom),
        maxZoom: map.getMaxZoom(),
      })
      this._update()
    })
  },

  onRemove() {
    this._markers.forEach((marker) => marker.remove())
    this._markers.clear()
  },

  getEvents() {
    return { moveend: this._update }
  },

  _update() {
    if (!this._labelsAt) return
    // Compare in pixels: in Albers the view isn't a rectangle in latitude and longitude,
    // so map.getBounds() would leave out places near the edges, or far more.
    const view = this._map.getPixelBounds().pad(0.25)
    const visible = new Map(
      this._labelsAt(this._map.getZoom())
        .filter(({ point }) => view.contains(point))
        .map((label) => [label.entry.id, label]),
    )
    for (const [id, marker] of this._markers) {
      if (visible.has(id)) continue
      marker.remove()
      this._markers.delete(id)
    }
    for (const [id, label] of visible) {
      if (!this._markers.has(id)) this._markers.set(id, this._createMarker(label).addTo(this._map))
    }
  },

  _createMarker({ entry, side }) {
    const text = document.createElement('span')
    text.textContent = entry.name
    return L.marker([entry.lat, entry.lng], {
      pane: this.options.pane,
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: `place place-${entry.style} place-${side}`,
        html: text,
        iconSize: [0, 0],
      }),
    })
  },
})
