// Rasters served by SNAP's Rasdaman. `classes` mirrors the color table defined in the
// server-side WMS style, which is what actually colors the map.

export const PERMAFROST = {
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
