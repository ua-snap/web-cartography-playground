<script setup>
import { ref } from 'vue'
import LegendPanel from './components/LegendPanel.vue'
import MapView from './components/MapView.vue'
import StaticMap from './components/StaticMap.vue'
import { FAIRBANKS_MAX_TEMPERATURE } from './map/staticMaps'

// Both maps show the same raster, center and scale, so they can be compared.
const { center, raster, width, height, opacity: initialOpacity } = FAIRBANKS_MAX_TEMPERATURE

const opacity = ref(initialOpacity)
const status = ref({})
</script>

<template>
  <main :style="{ '--map-width': `${width}px` }">
    <LegendPanel v-model:opacity="opacity" :raster="raster" :status="status" />

    <div class="maps">
      <section aria-labelledby="interactive-title">
        <h2 id="interactive-title">Interactive <span>Leaflet, Alaska Albers</span></h2>
        <!-- Zoom 3 is 512 m per pixel, the same as the image. -->
        <MapView
          v-model:status="status"
          :style="{ aspectRatio: `${width} / ${height}` }"
          :center="center"
          :zoom="3"
          :raster="raster"
          :opacity="opacity"
        />
      </section>
      <section aria-labelledby="static-title">
        <h2 id="static-title">Flattened <span>single image, Web Mercator</span></h2>
        <StaticMap :map="FAIRBANKS_MAX_TEMPERATURE" />
      </section>
    </div>
  </main>
</template>

<style scoped>
main {
  box-sizing: border-box;
  max-width: calc(2 * var(--map-width) + 24px + 2 * 16px);
  margin: 0 auto;
  padding: 16px;
}

.maps {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  margin-top: 20px;
}

h2 {
  margin: 0 0 6px;
  color: var(--ink);
  font-size: 16px;
  font-weight: 700;
}
h2 span {
  margin-left: 4px;
  color: var(--ink-soft);
  font-weight: 400;
}

@media (max-width: 860px) {
  main {
    max-width: calc(var(--map-width) + 2 * 16px);
  }
  .maps {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
