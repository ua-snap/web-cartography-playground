<script setup>
import { PLACES_CREDIT, USGS_CREDIT } from '../map/sources'

// An entry from staticMaps.js.
const props = defineProps({ map: { type: Object, required: true } })

const credits = [USGS_CREDIT, props.map.raster.attribution, PLACES_CREDIT].join(', ')
</script>

<template>
  <div>
    <img :src="`/maps/${map.file}`" :alt="map.alt" :width="map.width" :height="map.height" />
    <!-- Our own markup from sources.js and rasters.js, so safe to render as HTML. -->
    <p class="credits" v-html="credits"></p>
  </div>
</template>

<style scoped>
img {
  display: block;
  width: 100%;
  height: auto;
  background: #f2f2f2;
}

.credits {
  margin: 4px 0 0;
  color: var(--ink-soft);
  font-size: 12px;
}
.credits :deep(a) {
  color: inherit;
}
</style>
