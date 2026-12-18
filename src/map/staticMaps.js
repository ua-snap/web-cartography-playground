import { MAX_TEMPERATURE } from './rasters.js'

// Flattened maps, drawn by `npm run render-maps` into public/maps/ in Web Mercator. The
// file extension (.webp, .jpg or .png) sets the format.
export const FAIRBANKS_MAX_TEMPERATURE = {
  file: 'fairbanks-max-temperature.webp',
  alt: 'Map of the Fairbanks region. The projected hottest day is above 35 °C in the lowlands around Fairbanks, Nenana and Minto, 30 to 35 °C across most of the surrounding hills, and 20 to 30 °C on higher ground to the north, east and south.',
  center: [64.8378, -147.7164],
  width: 480, // CSS px; the file has twice as many
  height: 360,
  metersPerPixel: 512, // at the center, per CSS px
  labelZoom: 3, // how densely to label; see staticPlaceLabels
  raster: MAX_TEMPERATURE,
  opacity: 0.85,
}

export const STATIC_MAPS = [FAIRBANKS_MAX_TEMPERATURE]
