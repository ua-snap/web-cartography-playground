<script setup>
import { computed } from 'vue'

const props = defineProps({
  raster: { type: Object, required: true },
  status: { type: Object, required: true },
})
const opacity = defineModel('opacity', { type: Number, required: true })

const percent = computed({
  get: () => Math.round(opacity.value * 100),
  set: (value) => (opacity.value = value / 100),
})

// Some rasters have a break worth marking, such as freezing.
const divide = computed(() => props.raster.divide)
const divideIndex = computed(() =>
  props.raster.classes.findIndex((c) => c.from === divide.value?.at),
)
// The unit goes on one tick only: the marked break if there is one, else the last.
const unitIndex = computed(() =>
  divide.value ? divideIndex.value : props.raster.classes.length - 1,
)

const formatDegrees = (value) => String(value).replace('-', '−')

const named = (state) =>
  Object.keys(props.status)
    .filter((name) => props.status[name] === state)
    .join(', ')

const message = computed(() => {
  if (named('failed')) return `Couldn’t load: ${named('failed')}. Reload the page to try again.`
  if (named('loading')) return `Loading ${named('loading')}…`
  return ''
})
</script>

<template>
  <section class="panel" aria-labelledby="raster-title">
    <h1 id="raster-title">{{ raster.title }}</h1>
    <p class="description">{{ raster.description }}</p>

    <div
      class="legend"
      :class="{ divided: divide }"
      :style="{ '--classes': raster.classes.length, '--divide': divideIndex }"
    >
      <div v-if="divide" class="sides">
        <span>{{ divide.below }}</span>
        <span>{{ divide.above }}</span>
      </div>
      <div class="swatches" aria-hidden="true">
        <span v-for="c in raster.classes" :key="c.color">
          <i :style="{ background: c.color, opacity }"></i>
        </span>
      </div>
      <ol class="ticks" :aria-label="`Class breaks in ${raster.unit}`">
        <li
          v-for="(c, i) in raster.classes.slice(1)"
          :key="c.from"
          :class="{ marked: divide && i + 1 === divideIndex }"
          :style="{ '--i': i + 1 }"
        >
          {{ formatDegrees(c.from) }}{{ i + 1 === unitIndex ? ` ${raster.unit}` : '' }}
        </li>
      </ol>
    </div>

    <label class="opacity">
      <span>Opacity</span>
      <input v-model.number="percent" type="range" min="0" max="100" step="5" />
      <output>{{ percent }}%</output>
    </label>

    <p class="status" role="status">{{ message }}</p>
  </section>
</template>

<style scoped>
.panel {
  position: absolute;
  z-index: 1000;
  top: 12px;
  right: 12px;
  box-sizing: border-box;
  width: 336px;
  padding: 16px 18px 12px;
  background: #fff;
  border-top: 3px solid var(--ink);
  box-shadow: 0 1px 5px rgb(0 0 0 / 0.3);
  color: var(--ink);
  font-size: 15px;
  line-height: 1.4;
}

h1 {
  margin: 0 0 4px;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.2;
}

.description {
  margin: 0 0 16px;
  color: var(--ink-soft);
}

.sides {
  display: grid;
  grid-template-columns: calc(100% * var(--divide) / var(--classes)) 1fr;
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
}
.sides span:last-child {
  padding-left: 5px;
}

.swatches {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--classes), 1fr);
  border: 1px solid #8a8880;
}
.swatches i {
  display: block;
  height: 18px;
}
/* The marked break: runs from the side labels down through the bar. */
.divided .swatches::after {
  content: '';
  position: absolute;
  top: -24px;
  bottom: -5px;
  left: calc(100% * var(--divide) / var(--classes));
  width: 2px;
  translate: -50% 0;
  background: var(--ink);
}

.ticks {
  position: relative;
  height: 20px;
  margin: 6px 0 12px;
  padding: 0;
  list-style: none;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.ticks li {
  position: absolute;
  left: calc(100% * var(--i) / var(--classes));
  translate: -50% 0;
  white-space: nowrap;
}
.ticks .marked {
  font-weight: 700;
}

.opacity {
  display: grid;
  grid-template-columns: auto 1fr 4ch;
  gap: 10px;
  align-items: center;
}
.opacity input {
  min-width: 0;
  height: 24px;
  margin: 0;
  accent-color: var(--ink);
}
.opacity input:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}
.opacity output {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.status {
  margin: 6px 0 0;
  color: var(--ink-soft);
  font-size: 13px;
}

.status:empty {
  margin: 0;
}

@media (max-width: 640px) {
  .panel {
    position: static;
    width: 100%;
    padding: 12px 16px 6px;
  }
  /* Always reserve the line, so the map above doesn't change height. */
  .status {
    min-height: 1.4em;
  }
  .description {
    margin-bottom: 10px;
    font-size: 14px;
  }
}
</style>
