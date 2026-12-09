import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { adminProductSchema } from '@/lib/validations/schemas'
import { z } from 'zod'
import { STOCK_ADJUSTMENT_REASONS } from '@/lib/inventory/constants'
import { saveProductVariantCost } from '@/lib/admin/product-costs'

const productIdSchema = z.string().guid()
const productVisibilitySchema = z.object({ is_active: z.boolean() }).strict()

// PATCH /api/admin/products/[id] — update product + variant
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const parsedId = productIdSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json(
      { error: 'Invalid product ID.', details: parsedId.error.flatten().formErrors },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('is_admin, is_active, admin_role').eq('id', user.id).single()
  if (!profile?.is_admin || !profile.is_active) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const supabaseAdmin = createAdminClient()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid product data.', details: ['Request body must be valid JSON.'] }, { status: 400 })
  }

  if (
    typeof body === 'object' &&
    body !== null &&
    !Array.isArray(body) &&
    Object.keys(body).length === 1 &&
    'is_active' in body
  ) {
    const parsedVisibility = productVisibilitySchema.safeParse(body)
    if (!parsedVisibility.success) {
      return NextResponse.json(
        { error: 'Invalid product visibility.', details: parsedVisibility.error.flatten().fieldErrors },
        { status: 400 }
      )
    }

    const { data: updatedProduct, error: visibilityError } = await supabaseAdmin
      .from('products')
      .update({ is_active: parsedVisibility.data.is_active, updated_at: new Date().toISOString() })
      .eq('id', parsedId.data)
      .select('name, is_active')
      .maybeSingle()

    if (visibilityError) {
      console.error('Product visibility update failed:', visibilityError)
      return NextResponse.json({ error: 'Could not update product visibility.' }, { status: 500 })
    }
    if (!updatedProduct) return NextResponse.json({ error: 'Product not found.' }, { status: 404 })

    const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
      actor_id: user.id,
      action: updatedProduct.is_active ? 'activated' : 'deactivated',
      entity_type: 'product',
      entity_id: parsedId.data,
      details: { product_name: updatedProduct.name, is_active: updatedProduct.is_active },
    })
    if (activityError) {
      console.error('Product visibility activity log insert failed:', activityError)
      return NextResponse.json({ error: 'Product visibility changed, but its activity could not be recorded.' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  }

  const parsed = adminProductSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid product data.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    )
  }

  if (parsed.data.cost_price !== undefined && (profile.admin_role ?? 'owner') !== 'owner') {
    return NextResponse.json({ error: 'Owner access is required to manage product costs.' }, { status: 403 })
  }

  const { name, slug, short_description, description, category, feature_tags, product_content, is_active, price, cost_price, compare_price, stock, low_stock_threshold, hsn_code, gst_rate_percent, image_url, images } = parsed.data

  let currentImages: { id: string }[] = []
  if (images !== undefined) {
    const { data, error: imagesLookupError } = await supabaseAdmin
      .from('product_images')
      .select('id')
      .eq('product_id', parsedId.data)

    if (imagesLookupError) {
      console.error('Product images lookup failed:', imagesLookupError)
      return NextResponse.json({ error: 'Could not load product images.' }, { status: 500 })
    }

    currentImages = data ?? []
    const currentImageIds = new Set(currentImages.map((image) => image.id))
    const requestedImageIds = images.flatMap((image) => image.id ? [image.id] : [])
    if (
      new Set(requestedImageIds).size !== requestedImageIds.length ||
      requestedImageIds.some((imageId) => !currentImageIds.has(imageId))
    ) {
      return NextResponse.json({ error: 'One or more product images are invalid.' }, { status: 400 })
    }
  }

  const { error: productError } = await supabaseAdmin
    .from('products')
    .update({
      name,
      slug,
      short_description,
      description,
      category,
      feature_tags,
      product_content: product_content ?? null,
      is_active,
      hsn_code,
      gst_rate_bps: gst_rate_percent === null ? null : Math.round(gst_rate_percent * 100),
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsedId.data)

  if (productError) {
    console.error('Product update failed:', productError)
    return NextResponse.json({ error: 'Could not update product.' }, { status: 500 })
  }

  const { data: variant, error: variantLookupError } = await supabaseAdmin
    .from('product_variants')
    .select('id, stock')
    .eq('product_id', parsedId.data)
    .limit(1)
    .maybeSingle()
  if (variantLookupError) {
    console.error('Product variant lookup failed:', variantLookupError)
    return NextResponse.json({ error: 'Could not load product variant.' }, { status: 500 })
  }

  if (variant) {
    const { error: variantError } = await supabaseAdmin
      .from('product_variants')
      .update({ price, compare_price, low_stock_threshold, is_active })
      .eq('id', variant.id)
    if (variantError) {
      console.error('Product variant update failed:', variantError)
      return NextResponse.json({ error: 'Could not update product variant.' }, { status: 500 })
    }

    if (cost_price !== undefined) {
      const { error: costError } = await saveProductVariantCost(supabaseAdmin, variant.id, cost_price)
      if (costError) {
        console.error('Product cost update failed:', costError)
        return NextResponse.json({ error: 'Product was updated, but its cost could not be saved.' }, { status: 500 })
      }
    }

    const stockDelta = stock - variant.stock
    if (stockDelta !== 0) {
      const { error: stockError } = await supabase.rpc('adjust_stock', {
        p_variant_id: variant.id,
        p_delta: stockDelta,
        p_reason: STOCK_ADJUSTMENT_REASONS.correction,
        p_note: 'Stock updated from product editor',
        p_order_id: null,
      })
      if (stockError) {
        if (stockError.message.startsWith('Only ')) {
          return NextResponse.json({ error: stockError.message }, { status: 409 })
        }
        console.error('Product stock adjustment failed:', stockError)
        return NextResponse.json({ error: 'Could not adjust product stock.' }, { status: 500 })
      }
    }
  } else {
    const { data: newVariant, error: variantError } = await supabaseAdmin.from('product_variants').insert({
      product_id: parsedId.data,
      name: 'Single Unit',
      price,
      compare_price,
      low_stock_threshold,
      pack_quantity: 1,
      is_active,
      sort_order: 1,
    }).select('id').single()
    if (variantError || !newVariant) {
      console.error('Product variant insert failed:', variantError)
      return NextResponse.json({ error: 'Could not create product variant.' }, { status: 500 })
    }

    if (cost_price !== undefined) {
      const { error: costError } = await saveProductVariantCost(supabaseAdmin, newVariant.id, cost_price)
      if (costError) {
        console.error('Product cost insert failed:', costError)
        return NextResponse.json({ error: 'Product was updated, but its cost could not be saved.' }, { status: 500 })
      }
    }

    if (stock > 0) {
      const { error: stockError } = await supabase.rpc('adjust_stock', {
        p_variant_id: newVariant.id,
        p_delta: stock,
        p_reason: STOCK_ADJUSTMENT_REASONS.restock,
        p_note: 'Initial stock entered in product editor',
        p_order_id: null,
      })
      if (stockError) {
        console.error('Initial product stock adjustment failed:', stockError)
        return NextResponse.json({ error: 'Product was updated, but its initial stock could not be recorded.' }, { status: 500 })
      }
    }
  }

  if (images !== undefined) {
    const retainedImageIds = new Set<string>()
    for (const [index, image] of images.entries()) {
      const imageValues = {
        url: image.url,
        alt: image.alt || `${name} - Fresh Ride`,
        sort_order: index,
        is_primary: index === 0,
      }

      if (image.id) {
        const { error: imageError } = await supabaseAdmin
          .from('product_images')
          .update(imageValues)
          .eq('id', image.id)
          .eq('product_id', parsedId.data)
        if (imageError) {
          console.error('Product image update failed:', imageError)
          return NextResponse.json({ error: 'Could not update product images.' }, { status: 500 })
        }
        retainedImageIds.add(image.id)
      } else {
        const { data: insertedImage, error: imageError } = await supabaseAdmin
          .from('product_images')
          .insert({ product_id: parsedId.data, ...imageValues })
          .select('id')
          .single()
        if (imageError || !insertedImage) {
          console.error('Product image insert failed:', imageError)
          return NextResponse.json({ error: 'Could not add product images.' }, { status: 500 })
        }
        retainedImageIds.add(insertedImage.id)
      }
    }

    const removedImageIds = currentImages
      .map((image) => image.id)
      .filter((imageId) => !retainedImageIds.has(imageId))
    if (removedImageIds.length) {
      const { error: deleteImagesError } = await supabaseAdmin
        .from('product_images')
        .delete()
        .in('id', removedImageIds)
        .eq('product_id', parsedId.data)
      if (deleteImagesError) {
        console.error('Product image removal failed:', deleteImagesError)
        return NextResponse.json({ error: 'Could not remove product images.' }, { status: 500 })
      }
    }
  } else if (image_url) {
    const { data: image, error: imageLookupError } = await supabaseAdmin
      .from('product_images')
      .select('id')
      .eq('product_id', parsedId.data)
      .eq('is_primary', true)
      .limit(1)
      .maybeSingle()
    if (imageLookupError) {
      console.error('Product image lookup failed:', imageLookupError)
      return NextResponse.json({ error: 'Could not load product image.' }, { status: 500 })
    }

    if (image) {
      const { error: imageError } = await supabaseAdmin
        .from('product_images')
        .update({ url: image_url, alt: `${name} - Fresh Ride` })
        .eq('id', image.id)
      if (imageError) {
        console.error('Product image update failed:', imageError)
        return NextResponse.json({ error: 'Could not update product image.' }, { status: 500 })
      }
    } else {
      const { error: imageError } = await supabaseAdmin.from('product_images').insert({
        product_id: parsedId.data,
        url: image_url,
        alt: `${name} - Fresh Ride`,
        sort_order: 1,
        is_primary: true,
      })
      if (imageError) {
        console.error('Product image insert failed:', imageError)
        return NextResponse.json({ error: 'Could not create product image.' }, { status: 500 })
      }
    }
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: user.id,
    action: 'updated',
    entity_type: 'product',
    entity_id: parsedId.data,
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
    console.error('Product update activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Product updated, but its activity could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}

// DELETE /api/admin/products/[id]
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const parsedId = productIdSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json(
      { error: 'Invalid product ID.', details: parsedId.error.flatten().formErrors },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('is_admin, is_active').eq('id', user.id).single()
  if (!profile?.is_admin || !profile.is_active) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const supabaseAdmin = createAdminClient()
  const { data: product, error: lookupError } = await supabaseAdmin
    .from('products')
    .select('name')
    .eq('id', parsedId.data)
    .maybeSingle()
  if (lookupError) {
    console.error('Product lookup before deletion failed:', lookupError)
    return NextResponse.json({ error: 'Could not load product details.' }, { status: 500 })
  }
  if (!product) return NextResponse.json({ error: 'Product not found.' }, { status: 404 })

  const { error } = await supabaseAdmin.from('products').delete().eq('id', parsedId.data)
  if (error) {
    console.error('Product delete failed:', error)
    if (error.code === '23503') {
      return NextResponse.json(
        { error: 'This product has stock history or is linked to existing orders, so it cannot be deleted. Deactivate it instead.' },
        { status: 409 }
      )
    }
    return NextResponse.json({ error: 'Could not delete product.' }, { status: 500 })
  }

  const { error: activityError } = await supabaseAdmin.from('admin_activity_log').insert({
    actor_id: user.id,
    action: 'deleted',
    entity_type: 'product',
    entity_id: parsedId.data,
    details: { product_name: product.name },
  })
  if (activityError) {
    console.error('Product deletion activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Product deleted, but its activity could not be recorded.' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
