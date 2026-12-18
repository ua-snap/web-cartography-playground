<script setup>
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import L from 'leaflet'
import { ALASKA_ALBERS } from '../map/crs'
import {
  MINOR_ROADS_ZOOM,
  PANES,
  hillshadeLayer,
  rasterLayer,
  roadsLayer,
} from '../map/layers'
import { PlacesLayer } from '../map/PlacesLayer'

const props = defineProps({
  center: { type: Array, required: true },
  zoom: { type: Number, required: true },
  raster: { type: Object, required: true },
  opacity: { type: Number, required: true },
})

// 'loading' | 'ready' | 'failed', keyed by layer name
const status = defineModel('status', { type: Object, required: true })

const RETRY_DELAYS = [1000, 3000, 8000] // ms

const container = useTemplateRef('container')

// Kept out of Vue's reactivity on purpose: proxying Leaflet objects breaks them.
let map
let rasterTiles

function setStatus(name, value) {
  status.value = { ...status.value, [name]: value }
}

// Reports a tile layer's status. The map services sometimes drop a tile with a
// gateway error, so each tile gets a few retries before it counts as failed.
//
// This counts tiles itself because Leaflet's own `isLoading()` can stay true for good
// when someone zooms away and back before the tiles arrive.
function track(name, layer) {
  const pending = new Set()
  const failed = new Set()
  const update = () => {
    if (pending.size) setStatus(name, 'loading')
    else setStatus(name, failed.size ? 'failed' : 'ready')
  }

  layer.on('tileloadstart', ({ tile }) => {
    pending.add(tile)
    update()
  })
  layer.on('tileerror', ({ tile }) => {
    const { src } = tile
    const retries = Number(tile.dataset.retries ?? 0)
    if (retries < RETRY_DELAYS.length) {
      tile.dataset.retries = retries + 1
      setTimeout(() => {
        if (pending.has(tile)) tile.src = src
      }, RETRY_DELAYS[retries])
      return
    }
    pending.delete(tile)
    failed.add(tile)
    update()
  })
  layer.on('tileload tileunload tileabort', ({ tile }) => {
    pending.delete(tile)
    failed.delete(tile)
    update()
  })
  return layer
}

function onZoom() {
  container.value.classList.toggle('show-minor-roads', map.getZoom() >= MINOR_ROADS_ZOOM)
}

async function addRoads() {
  setStatus('roads', 'loading')
  try {
    const roads = await roadsLayer()
    if (!map) return // unmounted while loading
    roads.addTo(map)
    setStatus('roads', 'ready')
  } catch (error) {
    console.error(error)
    setStatus('roads', 'failed')
  }
}

onMounted(() => {
  map = L.map(container.value, {
    crs: ALASKA_ALBERS,
    center: props.center,
    zoom: props.zoom,
    maxZoom: ALASKA_ALBERS.options.resolutions.length - 1,
  })
  for (const [name, zIndex] of Object.entries(PANES)) {
    map.createPane(name).style.zIndex = zIndex
  }

  track('terrain', hillshadeLayer()).addTo(map)
  rasterTiles = track(props.raster.name, rasterLayer(props.raster))
  rasterTiles.setOpacity(props.opacity).addTo(map)
  new PlacesLayer().addTo(map)
  addRoads()
  onZoom()
  map.on('zoomend', onZoom)
  L.control.scale({ position: 'bottomleft' }).addTo(map)
})

watch(
  () => props.opacity,
  (opacity) => rasterTiles?.setOpacity(opacity),
)

onBeforeUnmount(() => {
  map?.remove()
  map = undefined
})
</script>

<template>
  <div ref="container" class="map" role="region" aria-label="Map centered on Fairbanks, Alaska"></div>
</template>

<!-- Not scoped: Leaflet creates these elements, so Vue can't tag them. -->
<style>
.map {
  height: 100%;
  background: #f2f2f2; /* flat ground in the hillshade */
  font-family: var(--font);
}

/* The credits wrap onto two lines on narrow screens; keep the scale bar above them. */
@media (max-width: 640px) {
  .map .leaflet-bottom.leaflet-left {
    bottom: 36px;
  }
}

/* Hillshade tiles are empty where USGS has no elevation data, mostly open ocean. Filling
   those areas like flat ground keeps the edge from showing through the raster. */
.leaflet-hillshade-pane img {
  background: #f2f2f2;
}

.leaflet-raster-pane {
  mix-blend-mode: multiply;
}

.road {
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-opacity: 1;
}
.road-casing {
  stroke: #fff;
  stroke-width: 4.5px;
  stroke-opacity: 0.75;
}
.road-line {
  stroke: var(--ink);
  stroke-width: 1.75px;
}
.road-minor {
  display: none;
}
.show-minor-roads .road-minor {
  display: initial;
}
.road-casing.road-minor {
  stroke-width: 2.5px;
}
.road-line.road-minor {
  stroke-width: 0.9px;
}

/* Sizes and weights must match STYLES in placeLabels.js, which measures the text. */
.place {
  color: var(--ink);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}
.place::before {
  content: '';
  position: absolute;
  width: 5px;
  height: 5px;
  translate: -50% -50%;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: #fff;
}
.place span {
  position: absolute;
  /* Halo, drawn behind the letters so it doesn't eat into them. */
  -webkit-text-stroke: 3px rgb(255 255 255 / 0.85);
  paint-order: stroke fill;
}
.place-right span {
  left: 7px;
  translate: 0 -50%;
}
.place-left span {
  right: 7px;
  translate: 0 -50%;
}
.place-top span {
  bottom: 7px;
  translate: -50% 0;
}
.place-bottom span {
  top: 7px;
  translate: -50% 0;
}

.place-major {
  font-size: 17px;
  font-weight: 700;
}
.place-major::before {
  width: 7px;
  height: 7px;
  background: var(--ink);
  border-color: #fff;
}
.place-town {
  font-size: 14px;
  font-weight: 600;
}
.place-minor {
  color: var(--ink-soft);
  font-size: 12px;
  font-weight: 400;
}
.place-minor::before {
  width: 3px;
  height: 3px;
  border-color: var(--ink-soft);
}
</style>
