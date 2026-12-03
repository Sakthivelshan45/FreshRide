import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatQuoteDate, parseQuoteSnapshot } from '@/lib/admin/quotes'
import type { Database } from '@/types/database'

type Quote = Database['public']['Tables']['quotes']['Row']

function pdfAmount(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100)
}

function safePdfText(value: string) {
  return value.replace(/[^\x20-\x7E]/g, ' ')
}

export function createQuotePdf(quote: Quote) {
  const snapshot = parseQuoteSnapshot(quote.quote_data)
  if (!snapshot) throw new Error('Stored quote details are invalid.')

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 14
  const sellerName = snapshot.seller_snapshot.legal_business_name || 'Butterfly FreshRide'
  const buyerName = snapshot.buyer_snapshot.business_name || 'Customer'

  doc.setProperties({ title: `Quote ${quote.quote_number}`, subject: `Quotation for ${buyerName}` })
  doc.setFillColor(31, 77, 58)
  doc.rect(0, 0, pageWidth, 6, 'F')
  doc.setTextColor(31, 77, 58)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(21)
  doc.text('QUOTATION', margin, 20)
  doc.setFontSize(11)
  doc.text(safePdfText(sellerName), margin, 29)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(80, 95, 86)
  const sellerMeta = [
    snapshot.seller_snapshot.trade_name,
    snapshot.seller_snapshot.registered_address,
    snapshot.seller_snapshot.gstin ? `GSTIN: ${snapshot.seller_snapshot.gstin}` : '',
    [snapshot.seller_snapshot.phone, snapshot.seller_snapshot.email].filter(Boolean).join(' · '),
  ].filter(Boolean)
  let sellerY = 35
  for (const line of sellerMeta) {
    const wrapped = doc.splitTextToSize(safePdfText(line), 105)
    doc.text(wrapped, margin, sellerY)
    sellerY += wrapped.length * 3.5 + 1
  }

  doc.setFillColor(241, 246, 242)
  doc.roundedRect(129, 13, pageWidth - margin - 129, 37, 2, 2, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  doc.setTextColor(31, 77, 58)
  doc.text('QUOTE DETAILS', 134, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(65, 78, 70)
  doc.text('Quote no.', 134, 27)
  doc.text('Valid until', 134, 34)
  doc.text('Status', 134, 41)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(24, 54, 40)
  doc.text(quote.quote_number, 155, 27)
  doc.text(formatQuoteDate(quote.valid_until), 155, 34)
  doc.text(quote.status.toUpperCase(), 155, 41)

  const buyerY = Math.max(sellerY + 5, 58)
  doc.setFillColor(248, 250, 248)
  doc.roundedRect(margin, buyerY, pageWidth - margin * 2, 27, 2, 2, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  doc.setTextColor(31, 77, 58)
  doc.text('PREPARED FOR', margin + 4, buyerY + 6)
  doc.setFontSize(10)
  doc.setTextColor(24, 54, 40)
  doc.text(safePdfText(buyerName), margin + 4, buyerY + 13)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(65, 78, 70)
  const contact = [
    snapshot.buyer_snapshot.contact_person,
    snapshot.buyer_snapshot.email,
    snapshot.buyer_snapshot.phone,
    snapshot.buyer_snapshot.gstin ? `GSTIN: ${snapshot.buyer_snapshot.gstin}` : '',
    snapshot.buyer_snapshot.location,
  ].filter(Boolean).join(' · ')
  doc.text(doc.splitTextToSize(safePdfText(contact), pageWidth - margin * 2 - 8), margin + 4, buyerY + 19)

  autoTable(doc, {
    startY: buyerY + 33,
    head: [['Item', 'Qty', 'Unit price (INR)', 'GST', 'Tax (INR)', 'Line total (INR)']],
    body: snapshot.items.map((item) => [
      safePdfText(item.description),
      String(item.quantity),
      pdfAmount(item.unit_price_paise),
      `${item.gst_rate_bps / 100}%`,
      pdfAmount(item.tax_paise),
      pdfAmount(item.total_paise),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [31, 77, 58], textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { textColor: [40, 55, 46], fontSize: 8 },
    styles: { cellPadding: 2.5, lineColor: [220, 229, 222], lineWidth: 0.2 },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 12 },
      2: { halign: 'right', cellWidth: 25 },
      3: { halign: 'right', cellWidth: 13 },
      4: { halign: 'right', cellWidth: 22 },
      5: { halign: 'right', cellWidth: 25 },
    },
  })

  const tableEnd = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? buyerY + 55
  const totalsX = pageWidth - margin - 65
  const pageHeight = doc.internal.pageSize.getHeight()
  let totalsY = tableEnd + 9
  if (totalsY + 28 > pageHeight - 15) {
    doc.addPage()
    totalsY = 20
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(65, 78, 70)
  const totalRows = [
    ['Subtotal', snapshot.subtotal_paise],
    ['Discount', -snapshot.discount_paise],
    ['Taxable amount', snapshot.taxable_value_paise],
    ['GST', snapshot.total_tax_paise],
  ] as const
  for (const [label, amount] of totalRows) {
    doc.text(label, totalsX, totalsY)
    doc.text(`${amount < 0 ? '- ' : ''}INR ${pdfAmount(Math.abs(amount))}`, pageWidth - margin, totalsY, { align: 'right' })
    totalsY += 5
  }
  doc.setDrawColor(31, 77, 58)
  doc.line(totalsX, totalsY, pageWidth - margin, totalsY)
  totalsY += 6
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(31, 77, 58)
  doc.text('TOTAL', totalsX, totalsY)
  doc.text(`INR ${pdfAmount(snapshot.total_paise)}`, pageWidth - margin, totalsY, { align: 'right' })

  let contentY = totalsY + 12
  for (const [label, text] of [['Notes', snapshot.notes], ['Terms & conditions', snapshot.terms]] as const) {
    if (!text.trim()) continue
    const lines = doc.splitTextToSize(safePdfText(text), pageWidth - margin * 2)
    if (contentY + lines.length * 4 + 8 > pageHeight - 14) {
      doc.addPage()
      contentY = 20
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(31, 77, 58)
    doc.text(label.toUpperCase(), margin, contentY)
    contentY += 5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(65, 78, 70)
    doc.text(lines, margin, contentY)
    contentY += lines.length * 4 + 7
  }

  doc.setFontSize(7)
  doc.setTextColor(110, 120, 114)
  doc.text('This quotation is valid until the date shown above.', margin, pageHeight - 9)
  return doc.output('arraybuffer')
}

export function quoteFileName(quote: Quote) {
  return `${quote.quote_number.replace(/[^A-Z0-9-]/gi, '-')}.pdf`
}
