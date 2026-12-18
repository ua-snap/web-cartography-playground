<script setup>
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import L from 'leaflet'
import { ALASKA_ALBERS } from '../map/crs'
import {
  MINOR_ROADS_ZOOM,
  PANES,
  hillshadeLayer,
  placesLayer,
  rasterLayer,
  roadsLayer,
} from '../map/layers'

const props = defineProps({
  center: { type: Array, required: true },
  zoom: { type: Number, required: true },
  raster: { type: Object, required: true },
  opacity: { type: Number, required: true },
})

// 'loading' | 'ready' | 'failed', keyed by layer name
const status = defineModel('status', { type: Object, required: true })

const RETRY_DELAY = 1500 // ms

const container = useTemplateRef('container')

// Kept out of Vue's reactivity on purpose: proxying Leaflet objects breaks them.
let map
let rasterTiles
let places

function setStatus(name, value) {
  status.value = { ...status.value, [name]: value }
}

// Reports a tile layer's status. The map services sometimes drop a tile with a
// gateway error, so each tile gets one retry before it counts as failed.
function track(name, layer) {
  const retrying = new Set()
  const failed = new Set()
  const update = () => {
    if (layer.isLoading() || retrying.size) setStatus(name, 'loading')
    else setStatus(name, failed.size ? 'failed' : 'ready')
  }
  const forget = ({ tile }) => {
    retrying.delete(tile)
    failed.delete(tile)
  }

  layer.on('tileerror', (event) => {
    const { tile } = event
    const { src } = tile
    if (tile.dataset.retried) {
      forget(event)
      failed.add(tile)
      update()
      return
    }
    tile.dataset.retried = 'true'
    retrying.add(tile)
    setTimeout(() => {
      if (retrying.has(tile)) tile.src = src
    }, RETRY_DELAY)
  })
  layer.on('tileload tileunload', (event) => {
    forget(event)
    update()
  })
  layer.on('loading load', update)
  return layer
}

function onZoom() {
  const zoom = map.getZoom()
  places?.remove()
  places = placesLayer(zoom).addTo(map)
  container.value.classList.toggle('show-minor-roads', zoom >= MINOR_ROADS_ZOOM)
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
  rasterTiles = track('ground temperature', rasterLayer(props.raster))
  rasterTiles.setOpacity(props.opacity).addTo(map)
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

.place {
  color: var(--ink);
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
  left: 7px;
  translate: 0 -50%;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  /* Halo, drawn behind the letters so it doesn't eat into them. */
  -webkit-text-stroke: 3px rgb(255 255 255 / 0.85);
  paint-order: stroke fill;
}
.place-rank-0 span {
  font-size: 17px;
  font-weight: 700;
}
.place-rank-0::before {
  width: 7px;
  height: 7px;
  background: var(--ink);
  border-color: #fff;
}
.place-rank-1 span,
.place-rank-2 span {
  font-size: 14px;
  font-weight: 600;
}
</style>
