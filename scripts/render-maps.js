// Draws the flattened maps in src/map/staticMaps.js: npm run render-maps
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { GlobalFonts, createCanvas, loadImage } from '@napi-rs/canvas'
import { DOT, FONT_FAMILY, STYLES, staticPlaceLabels } from '../src/map/placeLabels.js'
import { HILLSHADE, fetchRoads, isHighway, rasterSource } from '../src/map/sources.js'
import { STATIC_MAPS } from '../src/map/staticMaps.js'

const OUTPUT = new URL('../public/maps/', import.meta.url)
const PIXEL_RATIO = 2
const QUALITY = 85

// Rasdaman's project() assumes X comes before Y in storage. Ours has Y first, so the grid is
// warped as if transposed, and comes out rotated by twice the local tilt of Alaska Albers.
// Small pieces stitched together keep each one's error to about half of a 4 km grid cell.
// Coverages stored with X first come out right and wouldn't need this.
const RASTER_PIECE = 16_000 // meters on the ground
const PARALLEL_REQUESTS = 6
// USGS in particular can return gateway errors for several seconds at a time.
const RETRY_DELAYS = [1000, 3000, 8000, 15_000, 30_000] // ms

// Colors and sizes match the CSS for the interactive map in MapView.vue.
const INK = '#2b2a26'
const INK_SOFT = '#5c5a52'
const FLAT_GROUND = 242 // gray level of level ground in the hillshade
const HALO = 'rgb(255 255 255 / 0.85)'
const ROAD_CASING = { color: 'rgb(255 255 255 / 0.75)', width: 4.5 }
const ROAD_LINE = { color: INK, width: 1.75 }

// ---- Projection ----

const EARTH_RADIUS = 6378137
const radians = (degrees) => (degrees * Math.PI) / 180
const degrees = (value) => (value * 180) / Math.PI

const toMercator = (lat, lng) => [
  EARTH_RADIUS * radians(lng),
  EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + radians(lat) / 2)),
]
const fromMercator = (x, y) => [
  degrees(2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2),
  degrees(x / EARTH_RADIUS),
]

function createView({ center, width, height, metersPerPixel }) {
  // Web Mercator stretches distances by 1 / cos(latitude).
  const stretch = 1 / Math.cos(radians(center[0]))
  const resolution = metersPerPixel * stretch
  const [centerX, centerY] = toMercator(...center)
  const west = centerX - (width / 2) * resolution
  const north = centerY + (height / 2) * resolution
  return {
    stretch,
    // WMS bounding box for part of the image, in CSS px.
    bbox: (x, y, w, h) => [
      west + x * resolution,
      north - (y + h) * resolution,
      west + (x + w) * resolution,
      north - y * resolution,
    ],
    project(lat, lng) {
      const [x, y] = toMercator(lat, lng)
      return { x: (x - west) / resolution, y: (north - y) / resolution }
    },
    get lngLatBounds() {
      const [x0, y0, x1, y1] = this.bbox(0, 0, width, height)
      const [south, westLng] = fromMercator(x0, y0)
      const [northLat, eastLng] = fromMercator(x1, y1)
      return [westLng, south, eastLng, northLat]
    },
  }
}

// ---- Requests ----

async function fetchWms({ url, params }, bbox, width, height) {
  const query = new URLSearchParams({
    service: 'WMS',
    request: 'GetMap',
    styles: '',
    ...params,
    crs: 'EPSG:3857',
    bbox: bbox.join(','),
    width,
    height,
  })
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`${url}?${query}`)
      const type = response.headers.get('content-type') ?? ''
      // WMS servers can report errors as XML with a 200 status.
      if (!response.ok || !type.startsWith('image/')) {
        throw new Error(`${response.status} ${type}`)
      }
      return await loadImage(Buffer.from(await response.arrayBuffer()))
    } catch (error) {
      if (attempt === RETRY_DELAYS.length) {
        throw new Error(`Couldn't load ${params.layers}: ${error.message}`, { cause: error })
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS[attempt]))
    }
  }
}

async function runInParallel(tasks, limit) {
  const queue = [...tasks]
  const worker = async () => {
    while (queue.length) await queue.shift()()
  }
  await Promise.all(Array.from({ length: limit }, worker))
}

// ---- Layers ----

async function fetchRaster({ raster, width, height, metersPerPixel }, view) {
  const canvas = createCanvas(width * PIXEL_RATIO, height * PIXEL_RATIO)
  const context = canvas.getContext('2d')
  const source = rasterSource(raster)
  const size = Math.max(1, Math.round(RASTER_PIECE / metersPerPixel)) // CSS px
  const tasks = []
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      tasks.push(async () => {
        const pixels = size * PIXEL_RATIO
        const image = await fetchWms(source, view.bbox(x, y, size, size), pixels, pixels)
        context.drawImage(image, x * PIXEL_RATIO, y * PIXEL_RATIO)
      })
    }
  }
  await runInParallel(tasks, PARALLEL_REQUESTS)
  return canvas
}

// USGS measures slopes in Web Mercator meters, which are stretched, so the hills come out
// too flat and pale. This deepens the shadows to match the same hillshade in Alaska Albers:
// gentle slopes by the full stretch, steep ones by less because they're already dark.
async function fetchHillshade({ width, height }, view) {
  const pixelWidth = width * PIXEL_RATIO
  const pixelHeight = height * PIXEL_RATIO
  const image = await fetchWms(HILLSHADE, view.bbox(0, 0, width, height), pixelWidth, pixelHeight)
  const canvas = createCanvas(pixelWidth, pixelHeight)
  const context = canvas.getContext('2d')
  // Areas without elevation data, mostly ocean, are transparent. Fill them as level ground.
  context.fillStyle = `rgb(${FLAT_GROUND} ${FLAT_GROUND} ${FLAT_GROUND})`
  context.fillRect(0, 0, pixelWidth, pixelHeight)
  context.drawImage(image, 0, 0)

  const pixels = context.getImageData(0, 0, pixelWidth, pixelHeight)
  const { data } = pixels
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] >= FLAT_GROUND) continue
    const shade = FLAT_GROUND * (data[i] / FLAT_GROUND) ** view.stretch
    data[i] = data[i + 1] = data[i + 2] = shade
  }
  context.putImageData(pixels, 0, 0)
  return canvas
}

function drawRoads(context, roads, project) {
  context.beginPath()
  for (const { geometry } of roads.features.filter(isHighway)) {
    const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates
    for (const line of lines) {
      line.forEach(([lng, lat], i) => {
        const { x, y } = project(lat, lng)
        if (i === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      })
    }
  }
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (const { color, width } of [ROAD_CASING, ROAD_LINE]) {
    context.strokeStyle = color
    context.lineWidth = width
    context.stroke()
  }
}

// `y` is the middle of the line of text.
function drawText(context, text, x, y, { size, weight, color = INK }) {
  context.font = `${weight} ${size}px ${FONT_FAMILY}`
  context.textAlign = 'left'
  context.textBaseline = 'alphabetic'
  const baseline = y + size * 0.312 // where the browser puts it at line-height 1
  context.lineJoin = 'round'
  context.lineWidth = 3
  context.strokeStyle = HALO
  context.strokeText(text, x, baseline)
  context.fillStyle = color
  context.fillText(text, x, baseline)
}

const DOTS = {
  major: { radius: 4.25, fill: INK, stroke: '#fff' },
  town: { radius: 3.25, fill: '#fff', stroke: INK },
  small: { radius: 3.25, fill: '#fff', stroke: INK },
  minor: { radius: 2.25, fill: '#fff', stroke: INK_SOFT },
}

function drawPlace(context, { entry, side, point: { x, y } }) {
  const { radius, fill, stroke } = DOTS[entry.style]
  context.beginPath()
  context.arc(x, y, radius, 0, 2 * Math.PI)
  context.fillStyle = fill
  context.fill()
  context.lineWidth = 1.5
  context.strokeStyle = stroke
  context.stroke()

  const { width, height } = entry
  const [left, middle] = {
    right: [x + DOT, y],
    left: [x - DOT - width, y],
    top: [x - width / 2, y - DOT - height / 2],
    bottom: [x - width / 2, y + DOT + height / 2],
  }[side]
  drawText(context, entry.name, left, middle, {
    ...STYLES[entry.style],
    color: entry.style === 'minor' ? INK_SOFT : INK,
  })
}

// Kilometers above the line, miles below. Returns the space it needs and how to draw it.
function scaleBar({ height, metersPerPixel }) {
  const margin = 12
  const maxWidth = 100
  const niceLength = (metersPerUnit) => {
    const most = (maxWidth * metersPerPixel) / metersPerUnit
    const power = 10 ** Math.floor(Math.log10(most))
    const value = [5, 3, 2, 1].find((step) => step * power <= most) * power
    return { value, width: (value * metersPerUnit) / metersPerPixel }
  }
  const km = niceLength(1000)
  const miles = niceLength(1609.344)
  const y = height - margin - 16
  return {
    box: [0, y - 20, margin + maxWidth + 8, height],
    draw(context) {
      const path = () => {
        context.beginPath()
        context.moveTo(margin, y - 5)
        context.lineTo(margin, y + 5)
        context.moveTo(margin, y)
        context.lineTo(margin + Math.max(km.width, miles.width), y)
        context.moveTo(margin + km.width, y - 5)
        context.lineTo(margin + km.width, y)
        context.moveTo(margin + miles.width, y)
        context.lineTo(margin + miles.width, y + 5)
      }
      for (const [color, width] of [[HALO, 4], [INK, 1.5]]) {
        context.lineCap = 'square'
        context.strokeStyle = color
        context.lineWidth = width
        path()
        context.stroke()
      }
      const style = { size: 12, weight: 500 }
      drawText(context, `${km.value} km`, margin + 5, y - 9, style)
      drawText(context, `${miles.value} mi`, margin + 5, y + 10, style)
    },
  }
}

// ---- Putting it together ----

function registerFont() {
  const require = createRequire(import.meta.url)
  const family = FONT_FAMILY.replaceAll('"', '')
  for (const subset of ['latin', 'latin-ext']) {
    const file = `@fontsource-variable/source-sans-3/files/source-sans-3-${subset}-wght-normal.woff2`
    if (!GlobalFonts.registerFromPath(require.resolve(file), family)) {
      throw new Error(`Couldn't load the font ${file}`)
    }
  }
}

async function render(map, places) {
  const { width, height, opacity, labelZoom } = map
  const view = createView(map)
  const [hillshade, raster, roads] = await Promise.all([
    fetchHillshade(map, view),
    fetchRaster(map, view),
    fetchRoads(view.lngLatBounds),
  ])

  const canvas = createCanvas(width * PIXEL_RATIO, height * PIXEL_RATIO)
  const context = canvas.getContext('2d')
  context.scale(PIXEL_RATIO, PIXEL_RATIO)

  context.drawImage(hillshade, 0, 0, width, height)

  context.globalCompositeOperation = 'multiply'
  context.globalAlpha = opacity
  context.drawImage(raster, 0, 0, width, height)
  context.globalCompositeOperation = 'source-over'
  context.globalAlpha = 1

  drawRoads(context, roads, view.project)

  const scale = scaleBar(map)
  const labels = staticPlaceLabels(places, {
    context,
    zoom: labelZoom,
    project: view.project,
    frame: [4, 4, width - 4, height - 4],
    reserved: [scale.box],
  })
  labels.forEach((label) => drawPlace(context, label))
  scale.draw(context)
  return canvas
}

const encode = {
  webp: (canvas) => canvas.encode('webp', QUALITY),
  jpg: (canvas) => canvas.encode('jpeg', QUALITY),
  png: (canvas) => canvas.encode('png'),
}

registerFont()
await mkdir(OUTPUT, { recursive: true })
const places = JSON.parse(
  await readFile(new URL('../src/map/places.json', import.meta.url), 'utf8'),
)
for (const map of STATIC_MAPS) {
  const start = performance.now()
  const data = await encode[map.file.split('.').pop()](await render(map, places))
  await writeFile(new URL(map.file, OUTPUT), data)
  const seconds = ((performance.now() - start) / 1000).toFixed(1)
  console.log(`${map.file}: ${Math.round(data.length / 1024)} KB in ${seconds} s`)
}
