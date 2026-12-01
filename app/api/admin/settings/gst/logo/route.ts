import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

const MAX_FILE_SIZE = 5 * 1024 * 1024
const FILE_SIGNATURES = {
  'image/jpeg': {
    extension: 'jpg',
    matches: (bytes: Uint8Array) =>
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  'image/png': {
    extension: 'png',
    matches: (bytes: Uint8Array) =>
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a,
  },
  'image/webp': {
    extension: 'webp',
    matches: (bytes: Uint8Array) =>
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50,
  },
} as const

export async function POST(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Choose a logo image to upload.' }, { status: 400 })
  }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Choose a logo image to upload.' }, { status: 400 })
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: 'Logo must be larger than 0 bytes and no more than 5 MB.' }, { status: 400 })
  }

  const imageType = FILE_SIGNATURES[file.type as keyof typeof FILE_SIGNATURES]
  if (!imageType) {
    return NextResponse.json({ error: 'Use a JPEG, PNG, or WebP logo.' }, { status: 400 })
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!imageType.matches(bytes)) {
    return NextResponse.json({ error: 'The file contents do not match its image type.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const path = `business/${crypto.randomUUID()}.${imageType.extension}`
  const { error: uploadError } = await supabaseAdmin.storage
    .from('business-logos')
    .upload(path, bytes, { contentType: file.type, cacheControl: '3600', upsert: false })

  if (uploadError) {
    console.error('Business logo upload failed:', uploadError)
    return NextResponse.json({ error: 'Could not upload the business logo.' }, { status: 500 })
  }

  const { data: signedUrl, error: signedUrlError } = await supabaseAdmin.storage
    .from('business-logos')
    .createSignedUrl(path, 60 * 60)

  if (signedUrlError) {
    console.error('Business logo preview URL creation failed:', signedUrlError)
    return NextResponse.json({ error: 'Logo uploaded, but its preview could not be created.' }, { status: 500 })
  }

  return NextResponse.json({ path, signedUrl: signedUrl.signedUrl })
}
