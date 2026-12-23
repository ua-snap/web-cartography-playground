import '@fontsource-variable/source-sans-3'
import './demo.css'
import { GRIDS, SLICES } from './slices.js'

const GEOSERVER = 'http://127.0.0.1:8085/geoserver/maps/wms'
const WIDTH = 480 // CSS px; the images have twice as many
const HEIGHT = 360
const MILES_ACROSS = 60
const METERS_PER_PIXEL = (MILES_ACROSS * 1609.344) / WIDTH

const PLACES = {
  Fairbanks: [64.8378, -147.7164],
  Anchorage: [61.1817, -149.993],
  Nome: [64.5107, -165.4447],
  Tok: [63.3367, -142.9856],
  Utqiaġvik: [71.2905, -156.789],
  Bethel: [60.7922, -161.756],
}

// Web Mercator bounds of a map centered on a place.
function bounds(lat, lng) {
  const radius = 6378137
  const radians = (lat * Math.PI) / 180
  const x = (radius * lng * Math.PI) / 180
  const y = radius * Math.log(Math.tan(Math.PI / 4 + radians / 2))
  // Web Mercator stretches distances by 1 / cos(latitude).
  const resolution = METERS_PER_PIXEL / Math.cos(radians)
  const [dx, dy] = [(WIDTH / 2) * resolution, (HEIGHT / 2) * resolution]
  return [x - dx, y - dy, x + dx, y + dy].map(Math.round)
}

// One finished map per request. Layers are drawn in order: zeus's raster first, then the
// hillshade multiplied over it, then water covering both, then roads and names.
function mapUrl(slice, lat, lng) {
  return `${GEOSERVER}?${new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: `${slice.name},hillshade,water,roads,places`,
    styles: '',
    srs: 'EPSG:3857',
    bbox: bounds(lat, lng).join(','),
    width: WIDTH * 2,
    height: HEIGHT * 2,
    format: 'image/jpeg',
    format_options: 'dpi:180', // doubles line widths and text to match
    bgcolor: '0xF2F2F2',
  })}`
}

const form = document.querySelector('form')
const status = document.querySelector('[role=status]')
const main = document.querySelector('main')
const { place, lat, lng } = form.elements

function createElement(tag, properties, ...children) {
  const element = Object.assign(document.createElement(tag), properties)
  element.append(...children)
  return element
}

function createGrid({ title, rows }) {
  const headings = rows[0].map(({ scenario }) =>
    createElement('div', { className: 'heading', textContent: scenario }),
  )
  const figures = rows.flat().map((slice) => {
    const image = Object.assign(new Image(WIDTH, HEIGHT), {
      src: mapUrl(slice, lat.valueAsNumber, lng.valueAsNumber),
      alt: `${slice.title}. ${slice.scenario}, ${slice.years}.`,
    })
    return createElement(
      'figure',
      {},
      image,
      createElement('figcaption', { textContent: slice.years }),
    )
  })
  return createElement(
    'section',
    {},
    createElement('h2', { textContent: title }),
    // Focusable so that it can be scrolled from the keyboard on narrow screens.
    createElement(
      'div',
      { className: 'grid', tabIndex: 0, role: 'group', ariaLabel: title },
      ...headings,
      ...figures,
    ),
  )
}

let drawing = 0
async function draw() {
  const id = ++drawing
  const start = performance.now()
  status.textContent = `Drawing ${SLICES.length} maps…`
  main.replaceChildren(...GRIDS.map(createGrid))
  // The baseline appears in every row, but it's one address, so the browser loads it once.
  const images = [...new Map([...main.querySelectorAll('img')].map((i) => [i.src, i])).values()]
  const results = await Promise.allSettled(images.map((image) => image.decode()))
  if (id !== drawing) return
  const failed = results.filter((result) => result.status === 'rejected').length
  const seconds = ((performance.now() - start) / 1000).toFixed(1)
  status.textContent = failed
    ? `${failed} of ${images.length} maps didn't load. Is GeoServer running? Start it with: npm run geoserver`
    : `Drew ${images.length} maps in ${seconds} seconds.`
}

function choosePlace() {
  ;[lat.value, lng.value] = PLACES[place.value]
  draw()
}

place.append(...Object.keys(PLACES).map((name) => new Option(name)))
place.addEventListener('change', choosePlace)
form.addEventListener('submit', (event) => {
  event.preventDefault()
  draw()
})
choosePlace()
