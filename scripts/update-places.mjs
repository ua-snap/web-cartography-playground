// Refreshes src/map/places.json from SNAP's community list: npm run update-places
//
// The app ships this trimmed copy because the full list is a 6 MB download covering the
// whole Arctic. Each place is [name, latitude, longitude, rank].
import { readFile, writeFile } from 'node:fs/promises'

const SOURCE = 'https://earthmaps.io/places/communities'
const REGIONS = [
  'Alaska',
  'Yukon',
  'Northwest Territories',
  'British Columbia',
  'Alberta',
  'Saskatchewan',
  'Manitoba',
]

// The list has no population or importance, so the most important places are hand-picked in
// place-ranks.json: ranks 0 to 3, each holding "Name, Region" entries in order.
const OTHER_COMMUNITY = 4
const NOT_A_COMMUNITY = 5

// The list also includes parks, military sites, mines and so on. This only affects how
// soon a label appears, so a wrong guess is harmless; ranking the place overrides it.
const NOT_A_COMMUNITY_NAME = new RegExp(
  [
    /State (Marine )?Park/,
    /(Protected|Protection|Management|Wildlife|Natural|Recreation|Public Use|Habitat) Area/,
    /Ecological Reserve|Conservancy|Refuge$|Sanctuary|Recreation|Critical Environmental Concern/,
    /National (Forest|Monument|Guard)|Nike Alaska|Naval Air|Weapons Range|(Radar|Training) Site/,
    /Research|(Field|Permafrost) Station|Pipeline|Airport|Dredge|Office|Trailer/,
    /Mine$|(Base|Logging) Camp$/,
  ]
    .map((part) => part.source)
    .join('|'),
)
const isCommunity = ({ name, region }) =>
  !NOT_A_COMMUNITY_NAME.test(name) &&
  // "Park" is usually a town on the prairies and a park in British Columbia.
  !(region === 'British Columbia' && /\bPark\b/.test(name))

const ranks = JSON.parse(await readFile(new URL('./place-ranks.json', import.meta.url)))
const rankByKey = new Map(
  Object.entries(ranks).flatMap(([rank, keys]) => keys.map((key) => [key, Number(rank)])),
)

const response = await fetch(SOURCE)
if (!response.ok) throw new Error(`${SOURCE} responded ${response.status}`)
const communities = (await response.json()).filter((c) => REGIONS.includes(c.region))

const used = new Map()
const places = communities.map((c) => {
  const key = `${c.name}, ${c.region}`
  const rank = rankByKey.get(key)
  if (rank !== undefined) used.set(key, (used.get(key) ?? 0) + 1)
  const fallback = isCommunity(c) ? OTHER_COMMUNITY : NOT_A_COMMUNITY
  return { key, place: [c.name, c.latitude, c.longitude, rank ?? fallback] }
})

const problems = [...rankByKey.keys()].filter((key) => used.get(key) !== 1)
if (problems.length) {
  throw new Error(
    'place-ranks.json entries that match no place, or several:\n' +
      problems.map((key) => `  ${key} (${used.get(key) ?? 0})`).join('\n'),
  )
}

// Most important first: label placement goes in this order.
const listOrder = new Map([...rankByKey.keys()].map((key, index) => [key, index]))
places.sort(
  ({ key: keyA, place: a }, { key: keyB, place: b }) =>
    a[3] - b[3] ||
    (listOrder.get(keyA) ?? 0) - (listOrder.get(keyB) ?? 0) ||
    a[0].localeCompare(b[0], 'en') ||
    a[1] - b[1],
)
const lines = places.map(({ place }) => JSON.stringify(place)).join(',\n')
await writeFile(new URL('../src/map/places.json', import.meta.url), `[\n${lines}\n]\n`)
console.log(`Wrote ${places.length} places`)
