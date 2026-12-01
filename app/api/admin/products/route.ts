import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { adminProductSchema } from '@/lib/validations/schemas'

// POST /api/admin/products — create new product
export async function POST(req: Request) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('is_admin, is_active').eq('id', user.id).single()
  if (!profile?.is_admin || !profile.is_active) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const supabaseAdmin = createAdminClient()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid product data.', details: ['Request body must be valid JSON.'] }, { status: 400 })
  }

  const parsed = adminProductSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid product data.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    )
  }

  const { name, slug, short_description, description, category, feature_tags, is_active, price, compare_price, stock, low_stock_threshold, hsn_code, gst_rate_percent, image_url, images } = parsed.data

  const { data: product, error: productError } = await supabaseAdmin
    .from('products')
    .insert({
      name,
      slug,
      short_description,
      description,
      category,
      feature_tags: feature_tags ?? [],
      is_active,
      hsn_code,
      gst_rate_bps: gst_rate_percent === null ? null : Math.round(gst_rate_percent * 100),
    })
    .select()
    .single()

  if (productError || !product) {
    console.error('Product insert failed:', productError)
    return NextResponse.json({ error: 'Could not create product.' }, { status: 500 })
  }

  const { error: variantError } = await supabaseAdmin.from('product_variants').insert({
    product_id: product.id,
    name: 'Single Unit',
    price,
    compare_price,
    stock,
    low_stock_threshold,
    pack_quantity: 1,
    is_active,
    sort_order: 1,
  })
  if (variantError) {
    console.error('Product variant insert failed:', variantError)
    return NextResponse.json({ error: 'Product was created, but its variant could not be saved.' }, { status: 500 })
  }

  const imagesToCreate = images ?? (image_url ? [{ url: image_url }] : [])
  if (imagesToCreate.length) {
    const { error: imageError } = await supabaseAdmin.from('product_images').insert(
      imagesToCreate.map((image, index) => ({
        product_id: product.id,
        url: image.url,
        alt: image.alt || `${name} - Fresh Ride`,
        sort_order: index,
        is_primary: index === 0,
      }))
    )
    if (imageError) {
      console.error('Product image insert failed:', imageError)
      return NextResponse.json({ error: 'Product was created, but its image could not be saved.' }, { status: 500 })
    }
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: user.id,
    action: 'created',
    entity_type: 'product',
    entity_id: product.id,
    details: {
      product_name: name,
      category,
      price,
      stock,
      is_active,
      hsn_code,
      gst_rate_percent,
    },
  })
  if (activityError) {
    console.error('Product creation activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Product created, but its activity could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({ success: true, id: product.id })
}
