import { notFound, redirect } from 'next/navigation'
import CreditNoteDetails from '@/components/admin/CreditNoteDetails'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata = { title: 'Credit note | Admin' }

export default async function CreditNotePage({ params }: { params: Promise<{ id: string }> }) {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const { id } = await params
  const supabaseAdmin = createAdminClient()
  const { data: creditNote, error } = await supabaseAdmin
    .from('credit_notes')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) {
    console.error('Credit note load failed:', error)
    throw new Error('Could not load this credit note.')
  }
  if (!creditNote) notFound()

  const [{ data: lines, error: linesError }, { data: invoice, error: invoiceError }] = await Promise.all([
    supabaseAdmin.from('credit_note_lines').select('*').eq('credit_note_id', creditNote.id).order('line_number'),
    supabaseAdmin.from('invoices').select('invoice_number').eq('id', creditNote.invoice_id).maybeSingle(),
  ])
  if (linesError || invoiceError) {
    console.error('Credit note related records load failed:', linesError ?? invoiceError)
    throw new Error('Could not load the original invoice or credit note lines.')
  }

  return <CreditNoteDetails creditNote={creditNote} lines={lines ?? []} invoiceNumber={invoice?.invoice_number ?? 'Unavailable'} />
}
