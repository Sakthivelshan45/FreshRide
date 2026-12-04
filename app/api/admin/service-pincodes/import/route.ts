import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { servicePincodeSchema } from '@/lib/validations/schemas'

const MAX_CSV_BYTES = 1024 * 1024
const MAX_IMPORT_ROWS = 5000

export async function POST(request: Request) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status })

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > MAX_CSV_BYTES) {
    return NextResponse.json({ error: 'CSV file must be no larger than 1 MB.' }, { status: 413 })
  }

  const csv = await request.text()
  if (new TextEncoder().encode(csv).byteLength > MAX_CSV_BYTES) {
    return NextResponse.json({ error: 'CSV file must be no larger than 1 MB.' }, { status: 413 })
  }

  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim().length > 0)
  const header = lines.shift()?.split(',').map((cell) => cell.trim().toLowerCase())
  if (
    !header ||
    header.length < 3 ||
    header.length > 4 ||
    header[0] !== 'pincode' ||
    header[1] !== 'min_days' ||
    header[2] !== 'max_days' ||
    (header.length === 4 && header[3] !== 'active')
  ) {
    return NextResponse.json({ error: 'CSV headers must be pincode,min_days,max_days and optional active.' }, { status: 400 })
  }
  if (lines.length === 0 || lines.length > MAX_IMPORT_ROWS) {
    return NextResponse.json({ error: `CSV must contain between 1 and ${MAX_IMPORT_ROWS} data rows.` }, { status: 400 })
  }

  const records = []
  const seenPincodes = new Set<string>()
  const rowErrors: string[] = []

  for (const [index, line] of lines.entries()) {
    const cells = line.split(',').map((cell) => cell.trim().replace(/^"(.*)"$/, '$1'))
    if (cells.length !== header.length) {
      rowErrors.push(`Row ${index + 2}: expected ${header.length} columns.`)
      continue
    }

    const record = {
      pincode: cells[0],
      min_days: Number(cells[1]),
      max_days: Number(cells[2]),
      active: header.length === 4 ? cells[3].toLowerCase() === 'true' : true,
    }
    const parsed = servicePincodeSchema.safeParse(record)
    if (!parsed.success || (header.length === 4 && !['true', 'false'].includes(cells[3].toLowerCase()))) {
      rowErrors.push(`Row ${index + 2}: invalid pincode, day range, or active value.`)
      continue
    }
    if (seenPincodes.has(parsed.data.pincode)) {
      rowErrors.push(`Row ${index + 2}: duplicate pincode ${parsed.data.pincode}.`)
      continue
    }
    seenPincodes.add(parsed.data.pincode)
    records.push(parsed.data)
  }

  if (rowErrors.length) {
    return NextResponse.json({ error: 'CSV contains invalid rows.', details: rowErrors.slice(0, 100) }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { error } = await supabase
    .from('service_pincodes')
    .upsert(records, { onConflict: 'pincode' })

  if (error) {
    console.error('Serviceable pincode CSV import failed:', error)
    return NextResponse.json({ error: 'Could not import serviceable pincodes.' }, { status: 500 })
  }

  return NextResponse.json({ success: true, imported: records.length })
}
