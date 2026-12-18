// Decides which place names fit at each zoom, and where each label goes.
//
// Places are tried in order of importance. A label that would touch one already placed
// tries the other sides of its dot, then waits for a closer zoom. Anything shown at one
// zoom gets first pick at the next, so zooming in only ever adds names. Placement depends
// on the zoom alone, not the view, so panning never reshuffles labels.

export const FONT_FAMILY = '"Source Sans 3 Variable"'
export const DOT = 7 // px, including a little air
const CELL = 128 // px, size of the collision grid's buckets

// Ranks come from scripts/update-places.mjs: 0 to 3 are hand-picked towns, 4 is every
// other community, and 5 is parks, military sites and the like.
const LAST_PICKED_RANK = 3
const RANKS = [
  { minZoom: 0, style: 'major' },
  { minZoom: 1, style: 'town' },
  { minZoom: 2, style: 'town' },
  { minZoom: 3, style: 'small' },
  { minZoom: 3, style: 'small' },
  { minZoom: 5, style: 'minor' },
]

// The CSS in MapView.vue matches these.
export const STYLES = {
  major: { size: 17, weight: 700 },
  town: { size: 14, weight: 600 },
  small: { size: 13, weight: 500 },
  minor: { size: 12, weight: 400 },
}

// Empty space to keep around each label, in px. Other communities get more at regional
// zooms: without it, every gap would fill with names and bury the data underneath.
const PADDING = 2
const REGIONAL_PADDING = { 3: 16, 4: 12, 5: 8 }

const SIDES = {
  right: (w, h) => [DOT, -h / 2, DOT + w, h / 2],
  left: (w, h) => [-DOT - w, -h / 2, -DOT, h / 2],
  top: (w, h) => [-w / 2, -DOT - h, w / 2, -DOT],
  bottom: (w, h) => [-w / 2, DOT, w / 2, DOT + h],
}

class CollisionGrid {
  cells = new Map();

  *keys([x0, y0, x1, y1]) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) yield `${i},${j}`
  }

  isFree(box) {
    for (const key of this.keys(box)) {
      for (const other of this.cells.get(key) ?? []) {
        if (box[0] < other[2] && other[0] < box[2] && box[1] < other[3] && other[1] < box[3]) {
          return false
        }
      }
    }
    return true
  }

  add(box) {
    for (const key of this.keys(box)) {
      if (!this.cells.has(key)) this.cells.set(key, [])
      this.cells.get(key).push(box)
    }
  }
}

function measure(places, context) {
  return places.map(([name, lat, lng, rank], id) => {
    const { minZoom, style } = RANKS[rank]
    const { size, weight } = STYLES[style]
    context.font = `${weight} ${size}px ${FONT_FAMILY}, sans-serif`
    const { width } = context.measureText(name)
    return { id, name, lat, lng, rank, minZoom, style, width, height: size }
  })
}

// Places labels in the order given, skipping any that don't fit.
//   project(lat, lng): returns {x, y} in pixels
//   sides: Map from entry id to the side a label must keep, placed without checking
//   showAll: keep labels that don't fit anyway
//   frame: [x0, y0, x1, y1] that labels must stay inside
//   reserved: boxes that labels must stay out of
function layOut(entries, { zoom, project, sides, showAll, frame, reserved = [] }) {
  const grid = new CollisionGrid()
  reserved.forEach((box) => grid.add(box))
  const labels = []
  const inFrame = ([x0, y0, x1, y1]) =>
    !frame || (x0 >= frame[0] && y0 >= frame[1] && x1 <= frame[2] && y1 <= frame[3])

  for (const entry of entries) {
    const point = project(entry.lat, entry.lng)
    const { x, y } = point
    const keep = sides?.get(entry.id)
    const padding = (entry.rank > LAST_PICKED_RANK && REGIONAL_PADDING[zoom]) || PADDING
    let placed = false
    const order = keep ? [keep] : Object.keys(SIDES)
    for (const side of order) {
      const [x0, y0, x1, y1] = SIDES[side](entry.width, entry.height)
      // The label together with its dot.
      const box = [
        x + Math.min(x0, -DOT / 2),
        y + Math.min(y0, -DOT / 2),
        x + Math.max(x1, DOT / 2),
        y + Math.max(y1, DOT / 2),
      ]
      const padded = [box[0] - padding, box[1] - padding, box[2] + padding, box[3] + padding]
      if (!keep && !(inFrame(box) && grid.isFree(padded))) continue
      grid.add(box)
      labels.push({ entry, side, point })
      placed = true
      break
    }
    if (!placed && showAll) labels.push({ entry, side: 'right', point })
  }
  return labels
}

// For the interactive map: returns a function from zoom to its labels.
// `project(lat, lng, zoom)` returns a Leaflet point in pixels. At `maxZoom`, places that
// still don't fit are shown anyway, so every name can be reached.
export function createPlaceLabels(places, { project, maxZoom }) {
  const entries = measure(places, document.createElement('canvas').getContext('2d'))
  const zooms = []

  function labelsAt(zoom) {
    if (zooms[zoom]) return zooms[zoom]
    const previous = zoom > 0 ? labelsAt(zoom - 1) : []
    const sides = new Map(previous.map(({ entry, side }) => [entry.id, side]))
    const queue = [
      ...previous.map(({ entry }) => entry),
      ...entries.filter((e) => e.minZoom <= zoom && !sides.has(e.id)),
    ]
    return (zooms[zoom] = layOut(queue, {
      zoom,
      project: (lat, lng) => project(lat, lng, zoom),
      sides,
      showAll: zoom === maxZoom,
    }))
  }

  return labelsAt
}

// For a flattened map, which nobody can pan: whole labels only, none cut off by the edge.
// `zoom` picks the same density of names as that zoom on the interactive map.
export function staticPlaceLabels(places, { context, zoom, project, frame, reserved }) {
  const entries = measure(places, context).filter((entry) => entry.minZoom <= zoom)
  return layOut(entries, { zoom, project, frame, reserved })
}

export async function loadLabelFonts() {
  const fonts = Object.values(STYLES).map(({ size, weight }) =>
    document.fonts.load(`${weight} ${size}px ${FONT_FAMILY}`),
  )
  // If the font fails we measure with the fallback, which is close enough.
  await Promise.allSettled(fonts)
}
