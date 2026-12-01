import { NextResponse } from 'next/server'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { amountInWords, allocateProportionally, toPaise } from '@/lib/gst/money'
import { calculateTax } from '@/lib/gst/tax'
import { INDIAN_STATES } from '@/lib/gst/indian-states'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database, Json } from '@/types/database'
import { z } from 'zod'

const issueInvoiceSchema = z.object({ order_id: z.string().uuid() }).strict()
function getJsonText(value: Json, key: string): string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ''
  const field = value[key]
  return typeof field === 'string' ? field.trim() : ''
}

function getStateCode(value: string) {
  const normalized = value.trim().toLowerCase()
  if (/^\d{2}$/.test(normalized)) {
    return INDIAN_STATES.find((state) => state.code === normalized)?.code ?? null
  }
  return INDIAN_STATES.find((state) => state.name.toLowerCase() === normalized)?.code ?? null
}

function sumPaise(values: number[]) {
  const sum = values.reduce((current, value) => current + BigInt(value), BigInt(0))
  if (sum > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Invoice total exceeds the supported safe integer range.')
  }
  return Number(sum)
}

function getBuyerField(snapshot: Json, key: string) {
  return getJsonText(snapshot, key)
}

export async function GET(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  const url = new URL(request.url)
  const search = (url.searchParams.get('q') ?? '').trim().toLowerCase()
  const month = url.searchParams.get('month') ?? ''
  let start: string | null = null
  let end: string | null = null
  if (month) {
    const match = /^(\d{4})-(\d{2})$/.exec(month)
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) {
      return NextResponse.json({ error: 'Month must use the YYYY-MM format.' }, { status: 400 })
    }
    const year = Number(match[1])
    const monthIndex = Number(match[2]) - 1
    start = new Date(Date.UTC(year, monthIndex, 1)).toISOString()
    end = new Date(Date.UTC(year, monthIndex + 1, 1)).toISOString()
  }

  const supabaseAdmin = createAdminClient()
  const invoices: Database['public']['Tables']['invoices']['Row'][] = []
  for (let offset = 0; ; offset += 1000) {
    let query = supabaseAdmin
      .from('invoices')
      .select('*')
      .order('issued_at', { ascending: false })
      .range(offset, offset + 999)
    if (start && end) query = query.gte('issued_at', start).lt('issued_at', end)

    const { data, error } = await query
    if (error) {
      console.error('Admin invoice list load failed:', error)
      return NextResponse.json({ error: 'Could not load invoices.' }, { status: 500 })
    }
    invoices.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }

  const filtered = search
    ? invoices.filter((invoice) => {
        const buyer = invoice.buyer_snapshot
        return [
          invoice.invoice_number,
          getBuyerField(buyer, 'name'),
          getBuyerField(buyer, 'business_name'),
          getBuyerField(buyer, 'email'),
          getBuyerField(buyer, 'order_number'),
        ].some((value) => value.toLowerCase().includes(search))
      })
    : invoices

  return NextResponse.json({ invoices: filtered })
}

export async function POST(request: Request) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsed = issueInvoiceSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'A valid order ID is required.' }, { status: 400 })
  }

  const supabaseAdmin = createAdminClient()
  const { data: existingInvoice, error: existingError } = await supabaseAdmin
    .from('invoices')
    .select('id, invoice_number')
    .eq('order_id', parsed.data.order_id)
    .maybeSingle()

  if (existingError) {
    console.error('Existing invoice lookup failed:', existingError)
    return NextResponse.json({ error: 'Could not check for an existing invoice.' }, { status: 500 })
  }
  if (existingInvoice) {
    return NextResponse.json({
      success: true,
      invoice_id: existingInvoice.id,
      invoice_number: existingInvoice.invoice_number,
      existing: true,
    })
  }

  const [{ data: order, error: orderError }, { data: settings, error: settingsError }] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select('id, order_number, customer_name, customer_email, customer_phone, shipping_address, status, fulfillment_status, subtotal, discount, shipping, total, buyer_gstin, buyer_business_name')
      .eq('id', parsed.data.order_id)
      .maybeSingle(),
    supabaseAdmin.from('gst_settings').select('*').eq('id', true).maybeSingle(),
  ])

  if (orderError) {
    console.error('Order load for invoice failed:', orderError)
    return NextResponse.json({ error: 'Could not load this order.' }, { status: 500 })
  }
  if (settingsError) {
    console.error('GST settings load for invoice failed:', settingsError)
    return NextResponse.json({ error: 'Could not load business and GST settings.' }, { status: 500 })
  }
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
  if (!settings?.legal_business_name || !settings.gstin || !settings.state_code || !settings.registered_address) {
    return NextResponse.json({ error: 'Complete the legal business name, GSTIN, registered state and address before issuing invoices.' }, { status: 409 })
  }
  if (!['confirmed', 'processing', 'shipped', 'delivered'].includes(order.fulfillment_status)) {
    return NextResponse.json({ error: 'Only confirmed orders or later can be invoiced.' }, { status: 409 })
  }

  const { data: orderItems, error: itemsError } = await supabaseAdmin
    .from('order_items')
    .select('id, order_id, variant_id, product_name, variant_name, quantity, unit_price, total_price')
    .eq('order_id', order.id)

  if (itemsError) {
    console.error('Order item load for invoice failed:', itemsError)
    return NextResponse.json({ error: 'Could not load order items.' }, { status: 500 })
  }
  if (!orderItems?.length) return NextResponse.json({ error: 'This order has no invoiceable items.' }, { status: 409 })

  const variantIds = [...new Set(orderItems.flatMap((item) => item.variant_id ? [item.variant_id] : []))]
  if (variantIds.length !== new Set(orderItems.map((item) => item.variant_id)).size) {
    return NextResponse.json({ error: 'One or more older order items have no linked variant; correct them before issuing an invoice.' }, { status: 409 })
  }

  const { data: variants, error: variantsError } = await supabaseAdmin
    .from('product_variants')
    .select('id, product_id')
    .in('id', variantIds)
  if (variantsError) {
    console.error('Product variant lookup for invoice failed:', variantsError)
    return NextResponse.json({ error: 'Could not load product variants.' }, { status: 500 })
  }

  const productIds = [...new Set((variants ?? []).map((variant) => variant.product_id))]
  const { data: products, error: productsError } = await supabaseAdmin
    .from('products')
    .select('id, name, hsn_code, gst_rate_bps')
    .in('id', productIds)
  if (productsError) {
    console.error('Product tax lookup for invoice failed:', productsError)
    return NextResponse.json({ error: 'Could not load product tax details.' }, { status: 500 })
  }

  const variantProductIds = new Map((variants ?? []).map((variant) => [variant.id, variant.product_id]))
  const productById = new Map((products ?? []).map((product) => [product.id, product]))
  const productTaxRows = orderItems.map((item) => {
    const variantId = item.variant_id
    const productId = variantId ? variantProductIds.get(variantId) : null
    return productId ? productById.get(productId) : null
  })

  if (productTaxRows.some((product) => !product || !product.hsn_code?.trim() || product.gst_rate_bps === null)) {
    return NextResponse.json({ error: 'Set an HSN code and GST rate for every product before issuing an invoice. A zero rate is allowed when confirmed by your CA.' }, { status: 409 })
  }

  let lineBasePaise: number[]
  let discountPaise: number
  let shippingPaise: number
  try {
    lineBasePaise = orderItems.map((item) => toPaise(item.total_price))
    discountPaise = toPaise(order.discount)
    shippingPaise = toPaise(order.shipping)
  } catch {
    return NextResponse.json({ error: 'Order money values must be valid amounts with no more than two decimal places.' }, { status: 409 })
  }

  let discountByLine: number[]
  try {
    discountByLine = allocateProportionally(discountPaise, lineBasePaise)
  } catch (allocationError) {
    return NextResponse.json(
      { error: allocationError instanceof Error ? allocationError.message : 'Order discount could not be allocated.' },
      { status: 409 }
    )
  }

  const placeOfSupplyCode = getStateCode(getJsonText(order.shipping_address, 'state'))
  if (!placeOfSupplyCode) {
    return NextResponse.json({ error: 'The buyer address must have a valid Indian state before issuing an invoice.' }, { status: 409 })
  }
  const isInterState = placeOfSupplyCode !== settings.state_code
  const lines: {
    line_number: number
    line_type: 'product' | 'shipping'
    description: string
    hsn_code: string | null
    quantity: number
    unit_price_paise: number
    taxable_value_paise: number
    gst_rate_bps: number
    cgst_paise: number
    sgst_paise: number
    igst_paise: number
    total_paise: number
  }[] = []

  try {
    for (const [index, item] of orderItems.entries()) {
      const product = productTaxRows[index]
      if (!product || product.gst_rate_bps === null) throw new Error('Product tax details are incomplete.')
      const discountedAmount = lineBasePaise[index] - discountByLine[index]
      const tax = calculateTax({
        amountPaise: discountedAmount,
        gstRateBps: product.gst_rate_bps,
        priceIncludesGst: settings.product_prices_include_gst,
        isInterState,
      })
      lines.push({
        line_number: lines.length + 1,
        line_type: 'product',
        description: item.product_name?.trim() || product.name,
        hsn_code: product.hsn_code,
        quantity: item.quantity,
        unit_price_paise: toPaise(item.unit_price),
        taxable_value_paise: tax.taxableValuePaise,
        gst_rate_bps: product.gst_rate_bps,
        cgst_paise: tax.cgstPaise,
        sgst_paise: tax.sgstPaise,
        igst_paise: tax.igstPaise,
        total_paise: tax.totalPaise,
      })
    }

    if (shippingPaise > 0) {
      if (settings.shipping_gst_rate_bps === null) {
        return NextResponse.json({ error: 'Set the shipping GST treatment in Business and GST settings before issuing this invoice.' }, { status: 409 })
      }
      const shippingTax = calculateTax({
        amountPaise: shippingPaise,
        gstRateBps: settings.shipping_gst_rate_bps,
        priceIncludesGst: settings.shipping_prices_include_gst,
        isInterState,
      })
      lines.push({
        line_number: lines.length + 1,
        line_type: 'shipping',
        description: 'Shipping charges',
        hsn_code: settings.shipping_hsn_code,
        quantity: 1,
        unit_price_paise: shippingPaise,
        taxable_value_paise: shippingTax.taxableValuePaise,
        gst_rate_bps: settings.shipping_gst_rate_bps,
        cgst_paise: shippingTax.cgstPaise,
        sgst_paise: shippingTax.sgstPaise,
        igst_paise: shippingTax.igstPaise,
        total_paise: shippingTax.totalPaise,
      })
    }
  } catch (calculationError) {
    return NextResponse.json(
      { error: calculationError instanceof Error ? calculationError.message : 'Could not calculate invoice tax.' },
      { status: 409 }
    )
  }

  let taxableValuePaise: number
  let cgstPaise: number
  let sgstPaise: number
  let igstPaise: number
  let totalTaxPaise: number
  let totalPaise: number
  let subtotalPaise: number
  try {
    taxableValuePaise = sumPaise(lines.map((line) => line.taxable_value_paise))
    cgstPaise = sumPaise(lines.map((line) => line.cgst_paise))
    sgstPaise = sumPaise(lines.map((line) => line.sgst_paise))
    igstPaise = sumPaise(lines.map((line) => line.igst_paise))
    totalTaxPaise = sumPaise(lines.map((line) => line.cgst_paise + line.sgst_paise + line.igst_paise))
    totalPaise = sumPaise(lines.map((line) => line.total_paise))
    subtotalPaise = sumPaise(lineBasePaise)
  } catch {
    return NextResponse.json({ error: 'Calculated invoice values exceed the supported safe integer range.' }, { status: 409 })
  }
  let orderTotalPaise: number
  try {
    orderTotalPaise = toPaise(order.total)
  } catch {
    return NextResponse.json({ error: 'The order total is invalid and cannot be invoiced.' }, { status: 409 })
  }
  if (totalPaise !== orderTotalPaise) {
    return NextResponse.json({
      error: 'The calculated GST invoice does not match the amount recorded for this order. Reconcile checkout tax treatment before issuing it.',
    }, { status: 409 })
  }

  const data: Json = {
    place_of_supply_state_code: placeOfSupplyCode,
    seller_snapshot: {
      legal_business_name: settings.legal_business_name,
      trade_name: settings.trade_name,
      gstin: settings.gstin,
      pan: settings.pan,
      registered_address: settings.registered_address,
      state_code: settings.state_code,
      state_name: settings.state_name,
      phone: settings.phone,
      email: settings.email,
      logo_path: settings.logo_path,
      bank_details: settings.bank_details,
      terms: settings.terms,
      notes: settings.notes,
      authorised_signatory_name: settings.authorised_signatory_name,
    },
    buyer_snapshot: {
      name: order.customer_name,
      business_name: order.buyer_business_name,
      gstin: order.buyer_gstin,
      address: order.shipping_address,
      email: order.customer_email,
      phone: order.customer_phone,
      order_number: order.order_number,
    },
    subtotal_paise: subtotalPaise,
    discount_paise: discountPaise,
    shipping_paise: shippingPaise,
    taxable_value_paise: taxableValuePaise,
    cgst_paise: cgstPaise,
    sgst_paise: sgstPaise,
    igst_paise: igstPaise,
    total_tax_paise: totalTaxPaise,
    total_paise: totalPaise,
    total_in_words: amountInWords(totalPaise),
    lines,
  }

  const settingsPrefix = settings.invoice_prefix
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const issueDate = `${dateParts.find((part) => part.type === 'year')?.value}-${dateParts.find((part) => part.type === 'month')?.value}-${dateParts.find((part) => part.type === 'day')?.value}`
  const { data: issued, error: issueError } = await supabaseAdmin.rpc('issue_gst_invoice', {
    p_order_id: order.id,
    p_issue_date: issueDate,
    p_prefix: settingsPrefix,
    p_data: data,
    p_created_by: access.userId,
  })

  if (issueError) {
    const message = issueError.message
    if (message.includes('not eligible') || message.includes('Order not found')) {
      return NextResponse.json({ error: 'This order is no longer eligible for invoicing.' }, { status: 409 })
    }
    console.error('GST invoice issue failed:', issueError)
    if (issueError.code === 'PGRST202') {
      return NextResponse.json({
        error: 'The invoice database function is unavailable. Apply the latest Supabase migration and refresh the database schema cache.',
      }, { status: 503 })
    }
    if (issueError.code === '42702') {
      return NextResponse.json({
        error: 'The invoice database function needs the latest fix. Apply Supabase migration 014_fix_gst_invoice_rpc_ambiguity.sql, then retry.',
      }, { status: 500 })
    }
    return NextResponse.json({
      error: `Could not issue the invoice (database error ${issueError.code || 'unknown'}). Check the server logs.`,
    }, { status: 500 })
  }
  const invoice = issued?.[0]
  if (!invoice) {
    console.error('GST invoice issue returned no invoice record.')
    return NextResponse.json({ error: 'Could not confirm invoice creation.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    invoice_id: invoice.invoice_id,
    invoice_number: invoice.invoice_number,
    existing: false,
  })
}
