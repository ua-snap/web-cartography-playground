// Rasters served by SNAP's Rasdaman. `classes` mirrors the color table defined in the
// server-side WMS style, which is what actually colors the map.

export const PERMAFROST = {
  name: 'ground temperature', // in status messages
  title: 'Ground temperature at 3 meters',
  description:
    'Projected average for 2070–2099 under high emissions (RCP 8.5), from the GIPL permafrost model driven by a five-model climate average.',
  wmsLayer: 'crrel_gipl_outputs_nc_wms',
  style: 'ardac_magt3m_latecentury_era',
  // model 0 = 5ModelAvg, scenario 1 = RCP 8.5
  dimensions: { dim_model: 0, dim_scenario: 1 },
  attribution:
    'Ground temperature: <a href="https://catalog.snap.uaf.edu/geonetwork/srv/eng/catalog.search#/metadata/c24a957b-8a56-40bf-bc09-43a567182d36">GIPL, S. Marchenko / SNAP</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)',
  unit: '°C',
  divide: { at: 0, below: 'Below freezing', above: 'Above freezing' },
  // Each class runs from `from` up to the next class's `from`.
  classes: [
    { from: null, color: '#2166ac' },
    { from: -6, color: '#4393c3' },
    { from: -4, color: '#92c5de' },
    { from: -2, color: '#d1e5f0' },
    { from: -1, color: '#f7f7f7' },
    { from: 0, color: '#fddbc7' },
    { from: 1, color: '#f4a582' },
    { from: 2, color: '#d6604d' },
  ],
}

// Experimental: an unreleased coverage behind the cmip6_prebaked_thresholds branch of
// ua-snap/ardac, so its name may change or it may be removed from the server. Each value
// is a model's hottest day in the 30-year era, averaged across seven models.
export const MAX_TEMPERATURE = {
  name: 'maximum temperature',
  title: 'Highest daily maximum temperature',
  description:
    'Hottest day projected in 2071–2100 under very high emissions (SSP5-8.5), averaged across seven downscaled CMIP6 models.',
  wmsLayer: 'cmip6_wrf_4km_tmax_daily_wms_patch31d_30yr_crstephenson',
  style: 'ardac_tmax_era_max',
  // scenario: 0 = historical, 1 = SSP1-2.6, 2 = SSP2-4.5, 3 = SSP3-7.0, 4 = SSP5-8.5
  // era: 0 = 1981–2010 (historical only), 1 = 2041–2070, 2 = 2071–2100
  dimensions: { dim_scenario: 4, dim_era: 2 },
  attribution:
    'Maximum temperature: <a href="https://uaf-snap.org/">SNAP</a> / Alaska CASC (experimental)',
  unit: '°C',
  classes: [
    { from: null, color: '#4575b4' },
    { from: 10, color: '#91bfdb' },
    { from: 15, color: '#e0f3f8' },
    { from: 20, color: '#ffffbf' },
    { from: 25, color: '#fee090' },
    { from: 30, color: '#fc8d59' },
    { from: 35, color: '#d73027' },
  ],
}
