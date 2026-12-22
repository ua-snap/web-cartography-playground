// The zeus slices GeoServer publishes, each as its own layer. Shared by setup.js and the
// demo page. Any WMS coverage on zeus can be added the same way.

const METRICS = [
  {
    id: 'tmax',
    title: 'Hottest day',
    coverage: 'cmip6_wrf_4km_tmax_daily_wms_patch31d_30yr_crstephenson',
    style: 'ardac_tmax_era_max',
  },
  ...[20, 25, 30].map((threshold) => ({
    id: `days${threshold}`,
    title: `Days above ${threshold} °C`,
    coverage: 'cmip6_wrf_4km_tmax_days_above_patch31d_30yr_crstephenson',
    style: 'ardac_tmax_days_above',
    dimensions: { dim_threshold: threshold },
  })),
]

// Numbers are positions along the coverages' scenario and era axes.
const HISTORICAL = { scenario: 'Historical', years: '1981–2010', dim_scenario: 0, dim_era: 0 }
const SCENARIOS = [
  { scenario: 'SSP2-4.5', dim_scenario: 2 },
  { scenario: 'SSP3-7.0', dim_scenario: 3 },
  { scenario: 'SSP5-8.5', dim_scenario: 4 },
]
const ERAS = [
  { years: '2041–2070', dim_era: 1 },
  { years: '2071–2100', dim_era: 2 },
]

function slice(metric, { scenario, years, dim_scenario, dim_era }) {
  return {
    name: `${metric.id}_s${dim_scenario}e${dim_era}`,
    title: metric.title,
    scenario,
    years,
    coverage: metric.coverage,
    style: metric.style,
    dimensions: { ...metric.dimensions, dim_scenario, dim_era },
  }
}

// One grid per metric and one row per era. Every row starts with the historical baseline,
// so each projection can be read against it.
export const GRIDS = METRICS.map((metric) => {
  const baseline = slice(metric, HISTORICAL)
  return {
    title: metric.title,
    rows: ERAS.map((era) => [
      baseline,
      ...SCENARIOS.map((scenario) => slice(metric, { ...scenario, ...era })),
    ]),
  }
})

// Each slice once.
export const SLICES = [...new Set(GRIDS.flatMap(({ rows }) => rows.flat()))]
