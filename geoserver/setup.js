// Publishes the basemap and the zeus slices in the local GeoServer: npm run geoserver:setup
// Safe to run again after changing a style or slices.js.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { SLICES } from './slices.js'

const GEOSERVER = 'http://127.0.0.1:8085/geoserver'
const ZEUS = 'https://zeus.snap.uaf.edu/rasdaman/ows'
const WORKSPACE = 'maps'
const HOME = fileURLToPath(new URL('../.geoserver/', import.meta.url))
const CAPABILITIES = `${HOME}app/data_dir/www/zeus/`
// GeoServer's built-in login. This instance only listens on this computer.
const AUTHORIZATION = `Basic ${btoa('admin:geoserver')}`

async function rest(method, path, body, { type = 'application/xml', allow = [] } = {}) {
  const response = await fetch(`${GEOSERVER}/rest/${path}`, {
    method,
    body,
    headers: { authorization: AUTHORIZATION, 'content-type': type },
  })
  if (!response.ok && !allow.includes(response.status)) {
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`)
  }
}

// What GeoServer reads to learn about a WMS server. Zeus's own is 138 MB, nearly all of it
// lists of dates, and GeoServer downloads it again whenever a layer is saved.
//
// The slice is part of the GetMap address, so each slice needs its own file and store.
// GeoServer's "vendor parameters" setting looks like the obvious way to do this, but two
// slices of one coverage requested at the same moment can then come back swapped.
function capabilities({ coverage, style, dimensions }) {
  const address = `${ZEUS}?${new URLSearchParams(dimensions)}&`.replaceAll('&', '&amp;')
  const get = (url) =>
    `<DCPType><HTTP><Get><OnlineResource xlink:type="simple" xlink:href="${url}"/></Get></HTTP></DCPType>`
  // Both coverages so far share this grid.
  return `<?xml version="1.0" encoding="UTF-8"?>
<WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms" xmlns:xlink="http://www.w3.org/1999/xlink">
<Service><Name>WMS</Name><Title>zeus</Title><OnlineResource xlink:href="${ZEUS}"/></Service>
<Capability>
<Request>
<GetCapabilities><Format>text/xml</Format>${get(`${ZEUS}?`)}</GetCapabilities>
<GetMap><Format>image/png</Format>${get(address)}</GetMap>
</Request>
<Exception><Format>XML</Format></Exception>
<Layer><Title>zeus</Title><CRS>EPSG:3338</CRS>
<Layer><Name>${coverage}</Name><Title>${coverage}</Title><CRS>EPSG:3338</CRS>
<EX_GeographicBoundingBox><westBoundLongitude>-176.757</westBoundLongitude><eastBoundLongitude>-128.364</eastBoundLongitude><southBoundLatitude>54.763</southBoundLatitude><northBoundLatitude>72.325</northBoundLatitude></EX_GeographicBoundingBox>
<BoundingBox CRS="EPSG:3338" minx="-829709.543" miny="634211.02" maxx="946199.595" maxy="2478270.17"/>
<Style><Name>${style}</Name><Title>${style}</Title></Style>
</Layer></Layer>
</Capability></WMS_Capabilities>`
}

async function publishSlice(slice) {
  const { name, coverage, style } = slice
  const stores = `workspaces/${WORKSPACE}/wmsstores`
  await writeFile(`${CAPABILITIES}${name}.xml`, capabilities(slice))
  await rest('DELETE', `${stores}/${name}?recurse=true`, undefined, { allow: [404] })
  await rest(
    'POST',
    stores,
    `<wmsStore><name>${name}</name><type>WMS</type><enabled>true</enabled><capabilitiesURL>${GEOSERVER}/www/zeus/${name}.xml</capabilitiesURL><maxConnections>6</maxConnections><readTimeout>60</readTimeout><connectTimeout>30</connectTimeout></wmsStore>`,
  )
  const layers = `${stores}/${name}/wmslayers`
  await rest('POST', layers, `<wmsLayer><name>${name}</name><nativeName>${coverage}</nativeName></wmsLayer>`)
  await rest(
    'PUT',
    `${layers}/${name}`,
    `<wmsLayer><enabled>true</enabled><forcedRemoteStyle>${style}</forcedRemoteStyle><selectedRemoteStyles><string>${style}</string></selectedRemoteStyles></wmsLayer>`,
  )
}

async function publishBasemap() {
  const workspace = `workspaces/${WORKSPACE}`
  await rest('DELETE', `${workspace}?recurse=true`, undefined, { allow: [404] })
  await rest('POST', 'workspaces', `<workspace><name>${WORKSPACE}</name></workspace>`)
  await rest(
    'POST',
    `${workspace}/coveragestores`,
    `<coverageStore><name>hillshade</name><workspace>${WORKSPACE}</workspace><type>GeoTIFF</type><enabled>true</enabled><url>file://${HOME}data/hillshade.tif</url></coverageStore>`,
  )
  await rest(
    'POST',
    `${workspace}/coveragestores/hillshade/coverages`,
    '<coverage><name>hillshade</name><nativeName>hillshade</nativeName></coverage>',
  )
  await rest(
    'POST',
    `${workspace}/datastores`,
    `<dataStore><name>base</name><connectionParameters><entry key="dbtype">geopkg</entry><entry key="database">file://${HOME}data/base.gpkg</entry></connectionParameters></dataStore>`,
  )
  for (const layer of ['water', 'roads', 'places']) {
    await rest(
      'POST',
      `${workspace}/datastores/base/featuretypes`,
      `<featureType><name>${layer}</name><srs>EPSG:3338</srs></featureType>`,
    )
  }
  for (const layer of ['hillshade', 'water', 'roads', 'places']) {
    const sld = await readFile(new URL(`styles/${layer}.sld`, import.meta.url))
    await rest('POST', `${workspace}/styles?name=${layer}`, sld, {
      type: 'application/vnd.ogc.sld+xml',
    })
    await rest(
      'PUT',
      `layers/${WORKSPACE}:${layer}`,
      `<layer><defaultStyle><name>${layer}</name><workspace>${WORKSPACE}</workspace></defaultStyle></layer>`,
    )
  }
}

await rm(CAPABILITIES, { recursive: true, force: true }) // slices no longer listed
await mkdir(CAPABILITIES, { recursive: true })
await rest('POST', 'reset') // notices new fonts
await publishBasemap()
for (const slice of SLICES) await publishSlice(slice)
console.log(`Published the basemap and ${SLICES.length} zeus slices.`)
