import { createClient } from '@supabase/supabase-js'
import { unzipSync } from 'fflate'

const sourceUrl = 'https://download.geonames.org/export/zip/IN.zip'
const batchSize = 500

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running this script.')
}

const response = await fetch(sourceUrl)
if (!response.ok) {
  throw new Error(`Could not download GeoNames India postal codes (${response.status}).`)
}

const archive = unzipSync(new Uint8Array(await response.arrayBuffer()))
const postalFile = archive['IN.txt']
if (!postalFile) throw new Error('The GeoNames archive did not contain IN.txt.')

const rowsByPincode = new Map()
const lines = new TextDecoder().decode(postalFile).split(/\r?\n/)

for (const line of lines) {
  if (!line) continue
  const columns = line.split('\t')
  const [country, pincode, city, state, , district, , , , rawLat, rawLng, rawAccuracy] = columns
  const lat = Number(rawLat)
  const lng = Number(rawLng)

  if (
    country !== 'IN' ||
    !/^\d{6}$/.test(pincode) ||
    !state?.trim() ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < 6 || lat > 38 || lng < 68 || lng > 98
  ) {
    continue
  }

  const accuracy = Number(rawAccuracy) || 0
  const existing = rowsByPincode.get(pincode)
  if (existing && existing.accuracy >= accuracy) continue

  rowsByPincode.set(pincode, {
    pincode,
    city: city?.trim() || null,
    district: district?.trim() || null,
    state: state.trim(),
    lat,
    lng,
    accuracy,
  })
}

const rows = [...rowsByPincode.values()].map((row) => ({
  pincode: row.pincode,
  city: row.city,
  district: row.district,
  state: row.state,
  lat: row.lat,
  lng: row.lng,
}))
if (rows.length === 0) throw new Error('No valid Indian postal codes were found in the GeoNames dataset.')

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

for (let offset = 0; offset < rows.length; offset += batchSize) {
  const batch = rows.slice(offset, offset + batchSize)
  const { error } = await supabase.from('pincode_geo').upsert(batch, { onConflict: 'pincode' })
  if (error) throw new Error(`Could not seed pincode rows ${offset + 1}-${offset + batch.length}: ${error.message}`)
}

console.log(`Seeded ${rows.length.toLocaleString('en-IN')} Indian pincodes from GeoNames.`)
