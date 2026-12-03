import { NextResponse } from 'next/server'
import { z } from 'zod'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'
import { createQuotePdf, quoteFileName } from '@/lib/admin/quote-pdf'
import { getEffectiveQuoteStatus } from '@/lib/admin/quotes'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('staff')
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status })
  }
  const { id } = await params
  const parsedId = z.string().uuid().safeParse(id)
  if (!parsedId.success) return NextResponse.json({ error: 'Invalid quote ID.' }, { status: 400 })

  const { data: quote, error } = await createAdminClient()
    .from('quotes')
    .select('*')
    .eq('id', parsedId.data)
    .maybeSingle()
  if (error) {
    console.error('Quote PDF load failed:', error)
    return NextResponse.json({ error: 'Could not load this quote.' }, { status: 500 })
  }
  if (!quote) return NextResponse.json({ error: 'Quote not found.' }, { status: 404 })

  try {
    const pdf = createQuotePdf({
      ...quote,
      status: getEffectiveQuoteStatus(quote.status, quote.valid_until),
    })
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${quoteFileName(quote)}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (pdfError) {
    console.error('Quote PDF generation failed:', pdfError)
    return NextResponse.json({ error: 'Could not generate the quote PDF.' }, { status: 500 })
  }
}
