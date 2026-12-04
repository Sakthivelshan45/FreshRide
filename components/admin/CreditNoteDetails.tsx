'use client'

import Link from 'next/link'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Download } from 'lucide-react'
import type { Database, Json } from '@/types/database'
import { formatPrice } from '@/lib/utils/helpers'

type CreditNote = Database['public']['Tables']['credit_notes']['Row']
type CreditNoteLine = Database['public']['Tables']['credit_note_lines']['Row']

function snapshotText(snapshot: Json, key: string) {
  if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return ''
  const value = snapshot[key]
  return typeof value === 'string' ? value : ''
}

function amount(paise: number) {
  return formatPrice(paise / 100)
}

export default function CreditNoteDetails({
  creditNote,
  lines,
  invoiceNumber,
}: {
  creditNote: CreditNote
  lines: CreditNoteLine[]
  invoiceNumber: string
}) {
  function downloadPdf() {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    doc.setTextColor(31, 77, 58)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.text('CREDIT NOTE', 15, 20)
    doc.setFontSize(11)
    doc.text(snapshotText(creditNote.seller_snapshot, 'legal_business_name') || 'Seller', 15, 31)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(`Credit note: ${creditNote.credit_note_number}`, 15, 39)
    doc.text(`Original invoice: ${invoiceNumber}`, 15, 45)
    doc.text(`Date: ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(creditNote.issued_at))}`, 15, 51)
    doc.text(`Reason: ${creditNote.reason}`, 15, 57, { maxWidth: 175 })
    doc.text(`Buyer: ${snapshotText(creditNote.buyer_snapshot, 'business_name') || snapshotText(creditNote.buyer_snapshot, 'name')}`, 15, 65)
    doc.text(`Buyer GSTIN: ${snapshotText(creditNote.buyer_snapshot, 'gstin') || 'Unregistered'}`, 15, 71)
    autoTable(doc, {
      startY: 80,
      head: [['Item', 'HSN', 'Qty', 'Taxable', 'Rate', 'CGST', 'SGST', 'IGST', 'Total']],
      body: lines.map((line) => [
        line.description,
        line.hsn_code || '—',
        String(line.quantity),
        amount(line.taxable_value_paise),
        `${(line.gst_rate_bps / 100).toFixed(2)}%`,
        amount(line.cgst_paise),
        amount(line.sgst_paise),
        amount(line.igst_paise),
        amount(line.total_paise),
      ]),
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 7, cellPadding: 1.5 },
      headStyles: { fillColor: [31, 77, 58], textColor: 255 },
      margin: { left: 10, right: 10 },
    })
    const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150
    let summaryY = finalY + 10
    if (summaryY + 35 > 280) {
      doc.addPage()
      summaryY = 20
    }
    doc.setFontSize(9)
    doc.text(`Taxable value: ${amount(creditNote.taxable_value_paise)}`, 120, summaryY)
    doc.text(`CGST: ${amount(creditNote.cgst_paise)}  SGST: ${amount(creditNote.sgst_paise)}  IGST: ${amount(creditNote.igst_paise)}`, 120, summaryY + 7, { maxWidth: 75 })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text(`Credit total: ${amount(creditNote.total_paise)}`, 120, summaryY + 17)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(creditNote.total_in_words, 15, summaryY + 28, { maxWidth: 175 })
    doc.save(`${creditNote.credit_note_number.replace(/[^\w-]/g, '-')}.pdf`)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/refunds" className="text-sm font-medium text-[#1F4D3A] underline underline-offset-2">Back to refunds</Link>
        <button type="button" onClick={downloadPdf} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-medium text-white hover:bg-[#173c2d]">
          <Download aria-hidden="true" size={16} /> Download PDF
        </button>
      </div>
      <article className="mx-auto min-h-[297mm] max-w-[210mm] border border-[#E2E9E4] bg-white p-5 shadow-sm sm:p-10">
        <header className="border-b border-[#DDE5DE] pb-5">
          <h1 className="text-xl font-bold tracking-wide text-[#1F4D3A]">CREDIT NOTE</h1>
          <h2 className="mt-3 text-base font-semibold text-[#183628]">{snapshotText(creditNote.seller_snapshot, 'legal_business_name')}</h2>
          <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{snapshotText(creditNote.seller_snapshot, 'registered_address')}</p>
          <p className="mt-1 text-sm text-slate-700">GSTIN: {snapshotText(creditNote.seller_snapshot, 'gstin')}</p>
        </header>
        <section className="grid gap-4 py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Issued to</p>
            <p className="mt-1 font-semibold text-[#183628]">{snapshotText(creditNote.buyer_snapshot, 'business_name') || snapshotText(creditNote.buyer_snapshot, 'name')}</p>
            <p className="mt-1 text-sm text-slate-600">GSTIN: {snapshotText(creditNote.buyer_snapshot, 'gstin') || 'Unregistered'}</p>
          </div>
          <dl className="space-y-1 text-sm text-slate-600 sm:text-right">
            <div>Credit note <strong className="text-[#183628]">{creditNote.credit_note_number}</strong></div>
            <div>Original invoice <strong className="text-[#183628]">{invoiceNumber}</strong></div>
            <div>Date {new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(new Date(creditNote.issued_at))}</div>
            <div>Reason {creditNote.reason}</div>
          </dl>
        </section>
        <div className="overflow-x-auto">
          <p className="mb-2 text-xs text-slate-500">{lines.length} {lines.length === 1 ? 'line item' : 'line items'}</p>
          <table className="w-full min-w-[650px] border-collapse text-xs">
            <thead className="bg-[#1F4D3A] text-left text-white">
              <tr>{['#', 'Item', 'HSN', 'Qty', 'Taxable value', 'Rate', 'CGST', 'SGST', 'IGST', 'Total'].map((header) => <th key={header} className="px-2 py-2">{header}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEE9]">
              {lines.map((line, index) => (
                <tr key={line.id}>
                  <td className="px-2 py-2 tabular-nums text-slate-500">{index + 1}</td>
                  <td className="px-2 py-2">{line.description}</td><td className="px-2 py-2">{line.hsn_code || '—'}</td>
                  <td className="px-2 py-2">{line.quantity}</td><td className="px-2 py-2">{amount(line.taxable_value_paise)}</td>
                  <td className="px-2 py-2">{(line.gst_rate_bps / 100).toFixed(2)}%</td><td className="px-2 py-2">{amount(line.cgst_paise)}</td>
                  <td className="px-2 py-2">{amount(line.sgst_paise)}</td><td className="px-2 py-2">{amount(line.igst_paise)}</td>
                  <td className="px-2 py-2 font-semibold">{amount(line.total_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="ml-auto mt-6 max-w-xs space-y-2 border-t border-[#DDE5DE] pt-4 text-sm">
          <div className="flex justify-between"><dt>Taxable value</dt><dd>{amount(creditNote.taxable_value_paise)}</dd></div>
          <div className="flex justify-between"><dt>CGST</dt><dd>{amount(creditNote.cgst_paise)}</dd></div>
          <div className="flex justify-between"><dt>SGST</dt><dd>{amount(creditNote.sgst_paise)}</dd></div>
          <div className="flex justify-between"><dt>IGST</dt><dd>{amount(creditNote.igst_paise)}</dd></div>
          <div className="flex justify-between border-t border-[#DDE5DE] pt-2 text-base font-bold"><dt>Credit total</dt><dd>{amount(creditNote.total_paise)}</dd></div>
        </dl>
        <p className="mt-5 text-sm text-slate-600">{creditNote.total_in_words}</p>
      </article>
    </div>
  )
}
