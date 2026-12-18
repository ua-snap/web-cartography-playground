<script setup>
import { ref } from 'vue'
import LegendPanel from './components/LegendPanel.vue'
import MapView from './components/MapView.vue'
import { MAX_TEMPERATURE } from './map/rasters'

const FAIRBANKS = [64.8378, -147.7164]

const raster = MAX_TEMPERATURE
const opacity = ref(0.85)
const status = ref({})
</script>

<template>
  <main class="app">
    <!-- Zoom 3 is 512 m per pixel: 100 miles is roughly 315 px. -->
    <MapView
      v-model:status="status"
      :center="FAIRBANKS"
      :zoom="3"
      :raster="raster"
      :opacity="opacity"
    />
    <LegendPanel v-model:opacity="opacity" :raster="raster" :status="status" />
  </main>
</template>

<style scoped>
.app {
  position: relative;
  height: 100%;
}

/* On narrow screens the legend sits below the map, not over its credits. */
@media (max-width: 640px) {
  .app {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
  }
}
</style>
