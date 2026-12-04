// 'use client'

// import { useState } from 'react'
// import Link from 'next/link'
// import NextImage from 'next/image'
// import { ArrowLeft, Download, MessageCircle, LoaderCircle } from 'lucide-react'
// import { jsPDF } from 'jspdf'
// import autoTable from 'jspdf-autotable'
// import { StatusBadge } from '@/components/admin/AdminPrimitives'
// import { INDIAN_STATES } from '@/lib/gst/indian-states'
// import type { Database, Json } from '@/types/database'

// type Invoice = Database['public']['Tables']['invoices']['Row']
// type InvoiceLine = Database['public']['Tables']['invoice_lines']['Row']

// function snapshotValue(snapshot: Json, key: string): Json | null {
//   if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return null
//   return snapshot[key] ?? null
// }

// function snapshotText(snapshot: Json, key: string) {
//   const value = snapshotValue(snapshot, key)
//   return typeof value === 'string' ? value : ''
// }

// function snapshotAddress(snapshot: Json, key: string) {
//   const value = snapshotValue(snapshot, key)
//   if (typeof value !== 'object' || value === null || Array.isArray(value)) return ''
//   return Object.values(value)
//     .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
//     .join(', ')
// }

// function amount(paise: number) {
//   return new Intl.NumberFormat('en-IN', {
//     minimumFractionDigits: 2,
//     maximumFractionDigits: 2,
//   }).format(paise / 100)
// }

// function money(paise: number) {
//   return `₹${amount(paise)}`
// }

// function pdfMoney(paise: number) {
//   return `INR ${amount(paise)}`
// }

// function taxBreakdown(line: InvoiceLine, usePdfCurrency = false) {
//   const format = usePdfCurrency ? amount : money
//   const parts: string[] = []
//   if (line.cgst_paise > 0) parts.push(`CGST ${format(line.cgst_paise)}`)
//   if (line.sgst_paise > 0) parts.push(`SGST ${format(line.sgst_paise)}`)
//   if (line.igst_paise > 0) parts.push(`IGST ${format(line.igst_paise)}`)
//   return parts.length ? parts.join('\n') : 'No tax'
// }

// function stateName(stateCode: string) {
//   return INDIAN_STATES.find((state) => state.code === stateCode)?.name ?? stateCode
// }

// function fileDate(issuedAt: string) {
//   return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
//     .format(new Date(issuedAt))
// }

// async function imageAsPngDataUrl(url: string) {
//   const response = await fetch(url)
//   if (!response.ok) throw new Error('Could not load the invoice logo.')
//   const objectUrl = URL.createObjectURL(await response.blob())
//   try {
//     const image = new window.Image()
//     image.src = objectUrl
//     await image.decode()
//     const canvas = document.createElement('canvas')
//     canvas.width = image.naturalWidth
//     canvas.height = image.naturalHeight
//     const context = canvas.getContext('2d')
//     if (!context) throw new Error('Could not prepare the invoice logo.')
//     context.drawImage(image, 0, 0)
//     return canvas.toDataURL('image/png')
//   } finally {
//     URL.revokeObjectURL(objectUrl)
//   }
// }

// export default function InvoiceDetails({
//   invoice,
//   lines,
//   logoUrl,
// }: {
//   invoice: Invoice
//   lines: InvoiceLine[]
//   logoUrl: string | null
// }) {
//   const [downloading, setDownloading] = useState(false)
//   const [error, setError] = useState('')
//   const sellerName = snapshotText(invoice.seller_snapshot, 'legal_business_name')
//   const buyerBusiness = snapshotText(invoice.buyer_snapshot, 'business_name')
//   const buyerName = snapshotText(invoice.buyer_snapshot, 'name') || 'Customer'
//   const buyerAddress = snapshotAddress(invoice.buyer_snapshot, 'address')
//   const buyerPhone = snapshotText(invoice.buyer_snapshot, 'phone')
//   const sellerTradeName = snapshotText(invoice.seller_snapshot, 'trade_name')
//   const sellerAddress = snapshotText(invoice.seller_snapshot, 'registered_address')
//   const sellerGstin = snapshotText(invoice.seller_snapshot, 'gstin')
//   const sellerPan = snapshotText(invoice.seller_snapshot, 'pan')
//   const placeOfSupply = invoice.place_of_supply_state_code
//   const sellerStateCode = snapshotText(invoice.seller_snapshot, 'state_code')
//   const supplyType = sellerStateCode && sellerStateCode === placeOfSupply ? 'Intra-state supply' : 'Inter-state supply'
//   const orderNumber = snapshotText(invoice.buyer_snapshot, 'order_number') || '—'
//   const invoiceDateLabel = new Intl.DateTimeFormat('en-IN', {
//     dateStyle: 'long',
//     timeZone: 'Asia/Kolkata',
//   }).format(new Date(invoice.issued_at))
//   const bankDetails = snapshotValue(invoice.seller_snapshot, 'bank_details')
//   const bankValue = (key: string) => {
//     if (typeof bankDetails !== 'object' || bankDetails === null || Array.isArray(bankDetails)) return ''
//     const value = bankDetails[key]
//     return typeof value === 'string' ? value : ''
//   }

//   async function downloadPdf() {
//     setDownloading(true)
//     setError('')
//     try {
//       const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
//       const pageWidth = doc.internal.pageSize.getWidth()
//       const pageHeight = doc.internal.pageSize.getHeight()
//       const margin = 14
//       const sellerAddress = snapshotText(invoice.seller_snapshot, 'registered_address')
//       const sellerTradeName = snapshotText(invoice.seller_snapshot, 'trade_name')
//       const sellerGstin = snapshotText(invoice.seller_snapshot, 'gstin')
//       const sellerPan = snapshotText(invoice.seller_snapshot, 'pan')
//       const sellerStateCode = snapshotText(invoice.seller_snapshot, 'state_code')
//       const placeOfSupply = invoice.place_of_supply_state_code
//       const orderNumber = snapshotText(invoice.buyer_snapshot, 'order_number') || '—'
//       const buyerGstin = snapshotText(invoice.buyer_snapshot, 'gstin') || 'Unregistered'
//       const buyerNameLabel = [buyerBusiness, buyerName].filter(Boolean).join(' · ')

//       doc.setProperties({
//         title: `Tax Invoice ${invoice.invoice_number}`,
//         subject: `Invoice for order ${orderNumber}`,
//       })
//       doc.setFillColor(31, 77, 58)
//       doc.rect(0, 0, pageWidth, 5, 'F')

//       if (logoUrl) {
//         const logo = await imageAsPngDataUrl(logoUrl)
//         const imageSize = doc.getImageProperties(logo)
//         const scale = Math.min(37 / imageSize.width, 17 / imageSize.height)
//         const logoWidth = imageSize.width * scale
//         const logoHeight = imageSize.height * scale
//         doc.addImage(logo, 'PNG', pageWidth - margin - logoWidth, 10, logoWidth, logoHeight, undefined, 'FAST')
//       }

//       doc.setTextColor(31, 77, 58)
//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(20)
//       doc.text('TAX INVOICE', margin, 20)
//       doc.setFontSize(11)
//       doc.text(sellerName || 'Seller', margin, 30)
//       doc.setFont('helvetica', 'normal')
//       doc.setTextColor(90, 105, 96)
//       doc.setFontSize(8)
//       if (sellerTradeName && sellerTradeName !== sellerName) doc.text(`Trading as ${sellerTradeName}`, margin, 35)
//       const sellerAddressLines = doc.splitTextToSize(sellerAddress, 108)
//       doc.text(sellerAddressLines, margin, sellerTradeName && sellerTradeName !== sellerName ? 41 : 37)
//       const sellerMetaY = (sellerTradeName && sellerTradeName !== sellerName ? 41 : 37) + sellerAddressLines.length * 3.5 + 2
//       doc.setTextColor(49, 68, 57)
//       doc.text(`GSTIN  ${sellerGstin || '—'}`, margin, sellerMetaY)
//       doc.text(`PAN  ${sellerPan || '—'}`, margin, sellerMetaY + 4)
//       const sellerContact = [
//         snapshotText(invoice.seller_snapshot, 'phone'),
//         snapshotText(invoice.seller_snapshot, 'email'),
//       ].filter(Boolean).join('  ·  ')
//       if (sellerContact) doc.text(sellerContact, margin, sellerMetaY + 8)

//       doc.setFillColor(241, 246, 242)
//       doc.rect(130, 29, pageWidth - margin - 130, 43, 'F')
//       doc.setTextColor(31, 77, 58)
//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(7)
//       doc.text('INVOICE DETAILS', 135, 36)
//       doc.setFont('helvetica', 'normal')
//       doc.setTextColor(65, 78, 70)
//       doc.setFontSize(8)
//       doc.text('Invoice no.', 135, 43)
//       doc.setFont('helvetica', 'bold')
//       doc.setTextColor(24, 54, 40)
//       doc.text(invoice.invoice_number, 156, 43)
//       doc.setFont('helvetica', 'normal')
//       doc.setTextColor(65, 78, 70)
//       doc.text('Date', 135, 50)
//       doc.setFont('helvetica', 'bold')
//       doc.setTextColor(24, 54, 40)
//       doc.text(fileDate(invoice.issued_at), 156, 50)
//       doc.setFont('helvetica', 'normal')
//       doc.setTextColor(65, 78, 70)
//       doc.text('Place of supply', 135, 57)
//       doc.setFont('helvetica', 'bold')
//       doc.setTextColor(24, 54, 40)
//       doc.text(`${stateName(placeOfSupply)} (${placeOfSupply})`, 156, 57, { maxWidth: 36 })
//       doc.setFont('helvetica', 'normal')
//       doc.setFontSize(7)
//       doc.setTextColor(90, 105, 96)
//       doc.text('All amounts in Indian Rupees (INR)', pageWidth - margin, 68, { align: 'right' })

//       doc.setDrawColor(220, 229, 222)
//       doc.setLineWidth(0.35)
//       doc.line(margin, 77, pageWidth - margin, 77)
//       doc.setFillColor(248, 250, 248)
//       doc.rect(margin, 83, 87, 38, 'F')
//       doc.rect(105, 83, pageWidth - margin - 105, 38, 'F')

//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(7)
//       doc.setTextColor(31, 77, 58)
//       doc.text('BILL TO', margin + 4, 90)
//       doc.text('ORDER & SUPPLY', 109, 90)
//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(9)
//       doc.setTextColor(24, 54, 40)
//       doc.text(buyerNameLabel, margin + 4, 97, { maxWidth: 79 })
//       doc.setFont('helvetica', 'normal')
//       doc.setFontSize(7.5)
//       doc.setTextColor(65, 78, 70)
//       doc.text(`GSTIN  ${buyerGstin}`, margin + 4, 103)
//       doc.text(doc.splitTextToSize(buyerAddress || 'Address not provided', 79), margin + 4, 108)
//       doc.text(`Order  ${orderNumber}`, 109, 97, { maxWidth: 76 })
//       doc.text(`Place of supply  ${stateName(placeOfSupply)} (${placeOfSupply})`, 109, 104, { maxWidth: 76 })
//       const supplyType = sellerStateCode && sellerStateCode === placeOfSupply ? 'Intra-state supply' : 'Inter-state supply'
//       doc.text(supplyType, 109, 111)

//       autoTable(doc, {
//         startY: 127,
//         head: [['Description', 'HSN/SAC', 'Qty', 'Unit rate', 'Taxable', 'GST', 'Tax breakup', 'Line total']],
//         body: lines.map((line) => [
//           line.description,
//           line.hsn_code || '—',
//           String(line.quantity),
//           amount(line.unit_price_paise),
//           amount(line.taxable_value_paise),
//           `${(line.gst_rate_bps / 100).toFixed(2)}%`,
//           taxBreakdown(line, true),
//           amount(line.total_paise),
//         ]),
//         theme: 'striped',
//         styles: {
//           font: 'helvetica',
//           fontSize: 7,
//           cellPadding: 2,
//           overflow: 'linebreak',
//           lineColor: [226, 233, 228],
//           lineWidth: 0.15,
//           textColor: [49, 61, 53],
//           valign: 'middle',
//         },
//         headStyles: { fillColor: [31, 77, 58], textColor: 255, fontStyle: 'bold', minCellHeight: 8 },
//         alternateRowStyles: { fillColor: [247, 249, 247] },
//         columnStyles: {
//           0: { cellWidth: 43, fontStyle: 'bold' },
//           1: { cellWidth: 18 },
//           2: { cellWidth: 10, halign: 'center' },
//           3: { cellWidth: 20, halign: 'right' },
//           4: { cellWidth: 22, halign: 'right' },
//           5: { cellWidth: 13, halign: 'center' },
//           6: { cellWidth: 34, fontSize: 6.5 },
//           7: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
//         },
//         margin: { left: margin, right: margin, bottom: 18 },
//       })

//       const afterTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150
//       const totalTax = invoice.cgst_paise + invoice.sgst_paise + invoice.igst_paise
//       const summaryRows: { label: string; value: number; emphasize?: boolean }[] = [
//         { label: 'Subtotal', value: invoice.subtotal_paise },
//         ...(invoice.discount_paise > 0 ? [{ label: 'Discount', value: -invoice.discount_paise }] : []),
//         ...(invoice.shipping_paise > 0 ? [{ label: 'Shipping', value: invoice.shipping_paise }] : []),
//         { label: 'Taxable value', value: invoice.taxable_value_paise },
//         ...(invoice.cgst_paise > 0 ? [{ label: 'CGST', value: invoice.cgst_paise }] : []),
//         ...(invoice.sgst_paise > 0 ? [{ label: 'SGST', value: invoice.sgst_paise }] : []),
//         ...(invoice.igst_paise > 0 ? [{ label: 'IGST', value: invoice.igst_paise }] : []),
//         { label: 'Total tax', value: totalTax },
//       ]
//       const summaryHeight = summaryRows.length * 5.2 + 14
//       let summaryY = afterTable + 9
//       if (summaryY + summaryHeight + 48 > pageHeight - 12) {
//         doc.addPage()
//         summaryY = 18
//       }
//       const summaryX = 118
//       const summaryWidth = pageWidth - margin - summaryX
//       doc.setFillColor(241, 246, 242)
//       doc.rect(summaryX, summaryY, summaryWidth, summaryHeight, 'F')
//       doc.setFont('helvetica', 'normal')
//       doc.setFontSize(8)
//       let rowY = summaryY + 8
//       for (const row of summaryRows) {
//         doc.setFont('helvetica', row.emphasize ? 'bold' : 'normal')
//         doc.setTextColor(row.emphasize ? 24 : 65, row.emphasize ? 54 : 78, row.emphasize ? 40 : 70)
//         doc.text(row.label, summaryX + 5, rowY)
//         doc.text(`${row.value < 0 ? '-' : ''}${amount(Math.abs(row.value))}`, summaryX + summaryWidth - 5, rowY, { align: 'right' })
//         rowY += 5.2
//       }
//       doc.setDrawColor(196, 211, 200)
//       doc.line(summaryX + 5, rowY, summaryX + summaryWidth - 5, rowY)
//       rowY += 7
//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(10)
//       doc.setTextColor(24, 54, 40)
//       doc.text('GRAND TOTAL', summaryX + 5, rowY)
//       doc.text(pdfMoney(invoice.total_paise), summaryX + summaryWidth - 5, rowY, { align: 'right' })

//       const footerY = summaryY + summaryHeight + 10
//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(8)
//       doc.setTextColor(31, 77, 58)
//       doc.text('AMOUNT IN WORDS', margin, footerY)
//       doc.setFont('helvetica', 'normal')
//       doc.setTextColor(65, 78, 70)
//       doc.setFontSize(8)
//       doc.text(doc.splitTextToSize(invoice.total_in_words, 92), margin, footerY + 5)
//       const bankLines = [
//         bankValue('bank_name') && `Bank: ${bankValue('bank_name')}`,
//         bankValue('account_holder') && `Account holder: ${bankValue('account_holder')}`,
//         bankValue('account_number') && `A/C no.: ${bankValue('account_number')}`,
//         bankValue('ifsc') && `IFSC: ${bankValue('ifsc')}`,
//         bankValue('branch') && `Branch: ${bankValue('branch')}`,
//       ].filter((line): line is string => Boolean(line))
//       if (bankLines.length) {
//         doc.setFont('helvetica', 'bold')
//         doc.setTextColor(31, 77, 58)
//         doc.text('BANK DETAILS', margin, footerY + 20)
//         doc.setFont('helvetica', 'normal')
//         doc.setTextColor(65, 78, 70)
//         doc.text(doc.splitTextToSize(bankLines.join('  ·  '), 92), margin, footerY + 25)
//       }
//       const terms = snapshotText(invoice.seller_snapshot, 'terms')
//       const notes = snapshotText(invoice.seller_snapshot, 'notes')
//       const footerText = [terms, notes].filter(Boolean).join('\n')
//       if (footerText) {
//         doc.setFont('helvetica', 'normal')
//         doc.setFontSize(7)
//         doc.setTextColor(90, 105, 96)
//         doc.text(doc.splitTextToSize(footerText, 95), margin, footerY + 39)
//       }
//       doc.setDrawColor(196, 211, 200)
//       doc.line(143, footerY + 34, pageWidth - margin, footerY + 34)
//       doc.setFont('helvetica', 'bold')
//       doc.setFontSize(8)
//       doc.setTextColor(24, 54, 40)
//       doc.text(snapshotText(invoice.seller_snapshot, 'authorised_signatory_name') || 'Authorised signatory', pageWidth - margin, footerY + 39, { align: 'right' })
//       doc.setFont('helvetica', 'normal')
//       doc.setFontSize(7)
//       doc.setTextColor(90, 105, 96)
//       doc.text('Authorised signatory', pageWidth - margin, footerY + 44, { align: 'right' })
//       for (let page = 1; page <= doc.getNumberOfPages(); page += 1) {
//         doc.setPage(page)
//         doc.setDrawColor(220, 229, 222)
//         doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11)
//         doc.setFont('helvetica', 'normal')
//         doc.setFontSize(7)
//         doc.setTextColor(120, 130, 123)
//         doc.text(`Invoice ${invoice.invoice_number}`, margin, pageHeight - 6)
//         doc.text(`Page ${page} of ${doc.getNumberOfPages()}`, pageWidth - margin, pageHeight - 6, { align: 'right' })
//       }
//       doc.save(`${invoice.invoice_number.replace(/[^\w-]/g, '-')}.pdf`)
//     } catch (pdfError) {
//       setError(pdfError instanceof Error ? pdfError.message : 'Could not create the invoice PDF.')
//     } finally {
//       setDownloading(false)
//     }
//   }

//   function sendOnWhatsApp() {
//     const digits = buyerPhone.replace(/\D/g, '')
//     const phone = digits.length === 10 ? `91${digits}` : digits
//     const message = `Hello ${buyerName}, your GST invoice ${invoice.invoice_number} is ready. Total: ${money(invoice.total_paise)}. Please contact us if you need help.`
//     const target = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`
//     window.open(target, '_blank', 'noopener,noreferrer')
//   }

//   return (
//     <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
//       <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
//         <Link href="/admin/invoices" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[#1F4D3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
//           <ArrowLeft aria-hidden="true" size={16} /> Back to invoices
//         </Link>
//         <div className="flex flex-wrap gap-2">
//           <button type="button" onClick={downloadPdf} disabled={downloading} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-medium text-white hover:bg-[#173c2d] disabled:opacity-60">
//             {downloading ? <LoaderCircle aria-hidden="true" size={16} className="animate-spin" /> : <Download aria-hidden="true" size={16} />}
//             Download PDF
//           </button>
//           <button type="button" onClick={sendOnWhatsApp} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#CBD7CE] px-4 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">
//             <MessageCircle aria-hidden="true" size={16} /> Send on WhatsApp
//           </button>
//         </div>
//       </div>
//       {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

//       <article className="mx-auto w-full max-w-[210mm] overflow-hidden rounded-xl border border-[#DDE5DE] bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
//         <div className="h-2 bg-[#1F4D3A]" />
//         <header className="grid gap-6 border-b border-[#DDE5DE] bg-gradient-to-br from-[#F4F8F5] to-white p-6 sm:grid-cols-[1.4fr_0.9fr] sm:p-9">
//           <div>
//             <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#E4EEE7] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1F4D3A]">
//               <StatusBadge status="issued" label="Issued" />
//               GST invoice
//             </div>
//             <h1 className="text-3xl font-semibold text-[#183628]">Tax Invoice</h1>
//             <h2 className="mt-3 text-lg font-semibold text-[#183628]">{sellerName || 'Seller'}</h2>
//             {sellerTradeName && sellerTradeName !== sellerName && (
//               <p className="text-sm text-slate-600">Trading as {sellerTradeName}</p>
//             )}
//             <p className="mt-2 max-w-lg whitespace-pre-line text-sm leading-6 text-slate-600">{sellerAddress}</p>
//             <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
//               <span><strong className="text-[#183628]">GSTIN</strong> {sellerGstin || '—'}</span>
//               <span><strong className="text-[#183628]">PAN</strong> {sellerPan || '—'}</span>
//             </div>
//           </div>
//           <div className="flex flex-col items-start gap-4 sm:items-end">
//             {logoUrl && <NextImage src={logoUrl} alt="Business logo" width={150} height={70} unoptimized className="max-h-16 w-auto object-contain" />}
//             <dl className="w-full space-y-2 rounded-lg border border-[#DFE8E1] bg-white p-4 text-sm sm:max-w-xs">
//               <div className="flex justify-between gap-4">
//                 <dt className="text-slate-500">Invoice number</dt>
//                 <dd className="text-right font-semibold text-[#183628]">{invoice.invoice_number}</dd>
//               </div>
//               <div className="flex justify-between gap-4">
//                 <dt className="text-slate-500">Invoice date</dt>
//                 <dd className="text-right font-medium text-[#183628]">{invoiceDateLabel}</dd>
//               </div>
//               <div className="flex justify-between gap-4">
//                 <dt className="text-slate-500">Order number</dt>
//                 <dd className="text-right font-medium text-[#183628]">{orderNumber}</dd>
//               </div>
//             </dl>
//           </div>
//         </header>

//         <section className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
//           <div className="rounded-lg border border-[#E3EAE5] p-4 sm:p-5">
//             <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#52715E]">Bill to</h2>
//             <p className="mt-3 font-semibold text-[#183628]">{buyerBusiness || buyerName}</p>
//             {buyerBusiness && <p className="mt-1 text-sm text-slate-600">{buyerName}</p>}
//             <p className="mt-3 whitespace-pre-line text-sm leading-5 text-slate-600">{buyerAddress || 'Address not provided'}</p>
//             <p className="mt-3 text-xs text-slate-600"><strong className="text-[#183628]">Buyer GSTIN:</strong> {snapshotText(invoice.buyer_snapshot, 'gstin') || 'Unregistered'}</p>
//             {buyerPhone && <p className="mt-1 text-xs text-slate-600"><strong className="text-[#183628]">Phone:</strong> {buyerPhone}</p>}
//           </div>
//           <div className="rounded-lg border border-[#E3EAE5] bg-[#F8FAF8] p-4 sm:p-5">
//             <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#52715E]">Supply details</h2>
//             <dl className="mt-3 space-y-3 text-sm">
//               <div>
//                 <dt className="text-xs text-slate-500">Place of supply</dt>
//                 <dd className="mt-0.5 font-medium text-[#183628]">{stateName(placeOfSupply)} ({placeOfSupply})</dd>
//               </div>
//               <div>
//                 <dt className="text-xs text-slate-500">Supply type</dt>
//                 <dd className="mt-0.5 font-medium text-[#183628]">{supplyType}</dd>
//               </div>
//               <div>
//                 <dt className="text-xs text-slate-500">Currency</dt>
//                 <dd className="mt-0.5 font-medium text-[#183628]">Indian Rupee (INR)</dd>
//               </div>
//             </dl>
//           </div>
//         </section>

//         <section className="px-6 pb-6 sm:px-8 sm:pb-8">
//           <div className="mb-3 flex items-center justify-between">
//             <h2 className="text-sm font-semibold text-[#183628]">Invoice items</h2>
//             <p className="text-xs text-slate-500">Amounts in INR</p>
//           </div>
//           <div className="overflow-x-auto rounded-lg border border-[#DDE5DE]">
//             <table className="w-full min-w-[900px] border-collapse text-left text-xs">
//               <thead className="bg-[#1F4D3A] text-white">
//                 <tr>
//                   {['Description', 'HSN/SAC', 'Qty', 'Unit rate', 'Taxable value', 'GST', 'Tax breakup', 'Line total'].map((header) => (
//                     <th key={header} className="px-3 py-3 font-semibold">{header}</th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody className="divide-y divide-[#E8EEE9]">
//                 {lines.map((line) => (
//                   <tr key={line.id} className="even:bg-[#F8FAF8]">
//                     <td className="px-3 py-3 font-medium text-[#183628]">
//                       {line.description}
//                       {line.line_type === 'shipping' && <span className="mt-1 block text-[10px] font-normal text-slate-500">Shipping charge</span>}
//                     </td>
//                     <td className="px-3 py-3 text-slate-600">{line.hsn_code || '—'}</td>
//                     <td className="px-3 py-3 text-center tabular-nums">{line.quantity}</td>
//                     <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{money(line.unit_price_paise)}</td>
//                     <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{money(line.taxable_value_paise)}</td>
//                     <td className="whitespace-nowrap px-3 py-3 text-center tabular-nums">{(line.gst_rate_bps / 100).toFixed(2)}%</td>
//                     <td className="whitespace-nowrap px-3 py-3 text-right text-[10px] leading-5 tabular-nums">
//                       {line.cgst_paise > 0 && <span className="block">CGST {money(line.cgst_paise)}</span>}
//                       {line.sgst_paise > 0 && <span className="block">SGST {money(line.sgst_paise)}</span>}
//                       {line.igst_paise > 0 && <span className="block">IGST {money(line.igst_paise)}</span>}
//                       {line.cgst_paise === 0 && line.sgst_paise === 0 && line.igst_paise === 0 && <span className="text-slate-500">—</span>}
//                     </td>
//                     <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-[#183628] tabular-nums">{money(line.total_paise)}</td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         </section>

//         <section className="grid gap-8 border-t border-[#E6ECE7] bg-[#FBFCFB] p-6 sm:grid-cols-[1fr_0.9fr] sm:p-8">
//           <div className="space-y-5">
//             <div>
//               <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#52715E]">Amount in words</h2>
//               <p className="mt-2 text-sm leading-6 text-slate-700">{invoice.total_in_words}</p>
//             </div>
//             {(bankValue('bank_name') || bankValue('account_holder') || bankValue('account_number') || bankValue('ifsc') || bankValue('branch')) && (
//               <div>
//                 <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#52715E]">Bank details</h2>
//                 <p className="mt-2 text-xs leading-5 text-slate-600">
//                   {[bankValue('bank_name'), bankValue('branch')].filter(Boolean).join(' · ')}<br />
//                   {bankValue('account_holder') && <>Account holder: {bankValue('account_holder')}<br /></>}
//                   {bankValue('account_number') && <>A/C: {bankValue('account_number')}<br /></>}
//                   {bankValue('ifsc') && <>IFSC: {bankValue('ifsc')}</>}
//                 </p>
//               </div>
//             )}
//           </div>
//           <dl className="space-y-2 text-sm">
//             <div className="flex justify-between gap-4"><dt className="text-slate-600">Subtotal</dt><dd className="tabular-nums">{money(invoice.subtotal_paise)}</dd></div>
//             {invoice.discount_paise > 0 && <div className="flex justify-between gap-4"><dt className="text-slate-600">Discount</dt><dd className="tabular-nums">−{money(invoice.discount_paise)}</dd></div>}
//             {invoice.shipping_paise > 0 && <div className="flex justify-between gap-4"><dt className="text-slate-600">Shipping</dt><dd className="tabular-nums">{money(invoice.shipping_paise)}</dd></div>}
//             <div className="flex justify-between gap-4 border-t border-[#E0E8E2] pt-2 font-medium"><dt className="text-slate-700">Taxable value</dt><dd className="tabular-nums">{money(invoice.taxable_value_paise)}</dd></div>
//             {invoice.cgst_paise > 0 && <div className="flex justify-between gap-4"><dt className="text-slate-600">CGST</dt><dd className="tabular-nums">{money(invoice.cgst_paise)}</dd></div>}
//             {invoice.sgst_paise > 0 && <div className="flex justify-between gap-4"><dt className="text-slate-600">SGST</dt><dd className="tabular-nums">{money(invoice.sgst_paise)}</dd></div>}
//             {invoice.igst_paise > 0 && <div className="flex justify-between gap-4"><dt className="text-slate-600">IGST</dt><dd className="tabular-nums">{money(invoice.igst_paise)}</dd></div>}
//             <div className="flex justify-between gap-4"><dt className="text-slate-600">Total tax</dt><dd className="tabular-nums">{money(invoice.total_tax_paise)}</dd></div>
//             <div className="flex justify-between gap-4 rounded-md bg-[#1F4D3A] px-4 py-3 text-base font-bold text-white">
//               <dt>Grand total</dt><dd className="whitespace-nowrap tabular-nums">{money(invoice.total_paise)}</dd>
//             </div>
//           </dl>
//         </section>

//         <footer className="flex flex-col gap-8 border-t border-[#E6ECE7] p-6 sm:flex-row sm:items-end sm:justify-between sm:px-8">
//           <p className="max-w-lg whitespace-pre-line text-xs leading-5 text-slate-500">
//             {[snapshotText(invoice.seller_snapshot, 'terms'), snapshotText(invoice.seller_snapshot, 'notes')].filter(Boolean).join('\n')}
//           </p>
//           <div className="min-w-48 text-center">
//             <p className="text-sm font-semibold text-[#183628]">{snapshotText(invoice.seller_snapshot, 'authorised_signatory_name') || 'Authorised signatory'}</p>
//             <p className="mt-6 border-t border-[#CBD7CE] pt-2 text-xs text-slate-500">Authorised signatory</p>
//           </div>
//         </footer>
//       </article>
//     </div>
//   )
// }



'use client'

import { useState } from 'react'
import Link from 'next/link'
import NextImage from 'next/image'
import { ArrowLeft, Download, MessageCircle, LoaderCircle } from 'lucide-react'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { StatusBadge } from '@/components/admin/AdminPrimitives'
import { INDIAN_STATES } from '@/lib/gst/indian-states'
import type { Database, Json } from '@/types/database'

type Invoice = Database['public']['Tables']['invoices']['Row']
type InvoiceLine = Database['public']['Tables']['invoice_lines']['Row']
type RGB = [number, number, number]

/* ---------- Butterfly Fresh Ride palette ---------- */
const INK: RGB = [23, 35, 45]
const BODY: RGB = [50, 69, 57]
const MUTED: RGB = [91, 112, 98]
const GREEN: RGB = [26, 71, 49]
const SOFT_GREEN: RGB = [245, 247, 244]
const GOLD: RGB = [200, 169, 110]

/* ---------- Helpers ---------- */
function snapshotValue(snapshot: Json, key: string): Json | null {
  if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) return null
  return snapshot[key] ?? null
}

function snapshotText(snapshot: Json, key: string) {
  const value = snapshotValue(snapshot, key)
  return typeof value === 'string' ? value : ''
}

function snapshotAddress(snapshot: Json, key: string) {
  const value = snapshotValue(snapshot, key)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ''
  return Object.values(value)
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(', ')
}

/** Title-cases a value only if it was typed fully in lowercase ("indian bank" -> "Indian Bank"). */
function tidy(value: string) {
  return value && value === value.toLowerCase() ? value.replace(/\b\w/g, (c) => c.toUpperCase()) : value
}

function amount(paise: number) {
  return new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(paise / 100)
}

function money(paise: number) {
  return `₹${amount(paise)}`
}

function pdfMoney(paise: number) {
  return `INR ${amount(paise)}`
}

function stateName(stateCode: string) {
  return INDIAN_STATES.find((state) => state.code === stateCode)?.name ?? stateCode
}

function longDate(issuedAt: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(issuedAt))
}

async function imageAsPngDataUrl(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load the invoice logo.')
  const objectUrl = URL.createObjectURL(await response.blob())
  try {
    const image = new window.Image()
    image.src = objectUrl
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare the invoice logo.')
    context.drawImage(image, 0, 0)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export default function InvoiceDetails({
  invoice,
  lines,
  logoUrl,
}: {
  invoice: Invoice
  lines: InvoiceLine[]
  logoUrl: string | null
}) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  const sellerName = snapshotText(invoice.seller_snapshot, 'legal_business_name')
  const sellerTradeName = snapshotText(invoice.seller_snapshot, 'trade_name')
  const sellerAddress = snapshotText(invoice.seller_snapshot, 'registered_address')
  const sellerGstin = snapshotText(invoice.seller_snapshot, 'gstin')
  const sellerPan = snapshotText(invoice.seller_snapshot, 'pan')
  const sellerPhone = snapshotText(invoice.seller_snapshot, 'phone')
  const sellerEmail = snapshotText(invoice.seller_snapshot, 'email')
  const sellerStateCode = snapshotText(invoice.seller_snapshot, 'state_code')
  const signatory = tidy(snapshotText(invoice.seller_snapshot, 'authorised_signatory_name'))
  const footerText = [snapshotText(invoice.seller_snapshot, 'terms'), snapshotText(invoice.seller_snapshot, 'notes')]
    .filter(Boolean)
    .join('\n')
  const sellerTagline = sellerTradeName && sellerTradeName !== sellerName ? sellerTradeName : ''

  const buyerBusiness = tidy(snapshotText(invoice.buyer_snapshot, 'business_name'))
  const buyerName = tidy(snapshotText(invoice.buyer_snapshot, 'name')) || 'Customer'
  const buyerAddress = snapshotAddress(invoice.buyer_snapshot, 'address')
  const buyerPhone = snapshotText(invoice.buyer_snapshot, 'phone')
  const buyerGstin = snapshotText(invoice.buyer_snapshot, 'gstin') || 'Unregistered'
  const orderNumber = snapshotText(invoice.buyer_snapshot, 'order_number') || '—'

  const placeOfSupply = invoice.place_of_supply_state_code
  const placeLabel = `${stateName(placeOfSupply)} (${placeOfSupply})`
  const supplyType = sellerStateCode && sellerStateCode === placeOfSupply ? 'Intra-state supply' : 'Inter-state supply'
  const invoiceDateLabel = longDate(invoice.issued_at)

  const bankDetails = snapshotValue(invoice.seller_snapshot, 'bank_details')
  const bankValue = (key: string) => {
    if (typeof bankDetails !== 'object' || bankDetails === null || Array.isArray(bankDetails)) return ''
    const value = bankDetails[key]
    return typeof value === 'string' ? value : ''
  }
  const bankRows: [string, string][] = [
    ['Bank', tidy(bankValue('bank_name'))],
    ['Account holder', tidy(bankValue('account_holder'))],
    ['A/C no.', bankValue('account_number')],
    ['IFSC', bankValue('ifsc').toUpperCase()],
    ['Branch', tidy(bankValue('branch'))],
  ].filter((row): row is [string, string] => Boolean(row[1]))

  const summaryRows: { label: string; value: number }[] = [
    { label: 'Subtotal', value: invoice.subtotal_paise },
    ...(invoice.discount_paise > 0 ? [{ label: 'Discount', value: -invoice.discount_paise }] : []),
    ...(invoice.shipping_paise > 0 ? [{ label: 'Shipping', value: invoice.shipping_paise }] : []),
    { label: 'Taxable value', value: invoice.taxable_value_paise },
    ...(invoice.cgst_paise > 0 ? [{ label: 'CGST', value: invoice.cgst_paise }] : []),
    ...(invoice.sgst_paise > 0 ? [{ label: 'SGST', value: invoice.sgst_paise }] : []),
    ...(invoice.igst_paise > 0 ? [{ label: 'IGST', value: invoice.igst_paise }] : []),
  ]
  const lineSub = (line: InvoiceLine) =>
    [line.hsn_code ? `HSN/SAC ${line.hsn_code}` : '', line.line_type === 'shipping' ? 'Shipping charge' : ''].filter(Boolean).join('  ·  ')

  /* ============================== PDF (always one A4 page) ============================== */
  async function downloadPdf() {
    setDownloading(true)
    setError('')
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const W = doc.internal.pageSize.getWidth()
      const H = doc.internal.pageSize.getHeight()
      const margin = 18
      const right = W - margin
      const colX = 118
      const colW = right - colX

      doc.setProperties({
        title: `Tax Invoice ${invoice.invoice_number}`,
        subject: `Invoice for order ${orderNumber}`,
      })
      doc.setFillColor(...GREEN)
      doc.rect(0, 0, W, 3, 'F')
      doc.setFillColor(...GOLD)
      doc.rect(0, 3, W, 0.8, 'F')

      const put = (items: string[], x: number, y: number, font: 'normal' | 'bold', size: number, color: RGB, step = 4.2) => {
        doc.setFont('helvetica', font)
        doc.setFontSize(size)
        doc.setTextColor(...color)
        items.forEach((item, i) => doc.text(item, x, y + i * step))
        return y + items.length * step
      }

      /* ---- Masthead ---- */
      if (logoUrl) {
        const logo = await imageAsPngDataUrl(logoUrl)
        const size = doc.getImageProperties(logo)
        const scale = Math.min(44 / size.width, 19 / size.height)
        doc.addImage(logo, 'PNG', margin, 15, size.width * scale, size.height * scale, undefined, 'FAST')
      } else {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(15)
        doc.setTextColor(...INK)
        doc.text(sellerName || 'Seller', margin, 24)
        if (sellerTagline) put([sellerTagline], margin, 29, 'bold', 6.5, GREEN)
      }
      doc.setFont('times', 'bold')
      doc.setFontSize(24)
      doc.setTextColor(...INK)
      doc.text('TAX INVOICE', colX, 26)
      doc.setFontSize(9.5)
      doc.text(invoiceDateLabel, colX, 34)

      /* ---- Office address / To ---- */
      const blockY = 56
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      const sellerAddrLines: string[] = doc.splitTextToSize(sellerAddress || '', 78)
      let ly = put(['Office Address'], margin, blockY, 'bold', 8, INK)
      ly = put([sellerName || 'Seller'], margin, ly, 'bold', 8, BODY)
      ly = put(sellerAddrLines, margin, ly, 'normal', 8, BODY)
      ly += 2
      ly = put(
        [...(sellerPhone ? [sellerPhone] : []), ...(sellerEmail ? [sellerEmail] : []), `GSTIN: ${sellerGstin || '—'}`, `PAN: ${sellerPan || '—'}`],
        margin,
        ly,
        'normal',
        8,
        BODY,
      )

      const buyerAddrLines: string[] = doc.splitTextToSize(buyerAddress || 'Address not provided', colW)
      let ry = put(['To :'], colX, blockY, 'normal', 8, MUTED)
      ry = put([buyerBusiness || buyerName], colX, ry, 'bold', 9, INK, 4.6)
      if (buyerBusiness) ry = put([buyerName], colX, ry, 'normal', 8, BODY)
      ry = put(buyerAddrLines, colX, ry, 'normal', 8, BODY)
      ry += 2
      ry = put([...(buyerPhone ? [`Phone: ${buyerPhone}`] : []), `GSTIN: ${buyerGstin}`], colX, ry, 'normal', 8, BODY)

      /* ---- Invoice number / Total due ---- */
      const rowY = Math.max(ly, ry) + 9
      put(['Invoice Number'], margin, rowY, 'bold', 9.5, INK)
      put([invoice.invoice_number], margin, rowY + 6, 'bold', 10.5, GREEN)
      put([`Order  ${orderNumber}`], margin, rowY + 11.8, 'normal', 7.8, MUTED)
      put([`Place of supply  ${placeLabel}  ·  ${supplyType}`], margin, rowY + 15.8, 'normal', 7.8, MUTED)
      put(['Total Due :'], colX, rowY, 'bold', 9.5, INK)
      put([pdfMoney(invoice.total_paise)], colX, rowY + 9.5, 'bold', 17, INK)

      /* ---- Layout budget so everything fits on one page ---- */
      const bandH = 46
      const bandY = H - bandH
      const totalsH = summaryRows.length * 5.2 + 10
      const tableY = rowY + 24
      const headH = 8
      const tableLimit = bandY - 8 - totalsH - 9
      const nameW = 80 - 4
      const avail = tableLimit - tableY - headH

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      const wraps: string[][] = lines.map((l) => doc.splitTextToSize(l.description, nameW))
      const pads = [5.2, 4.2, 3.2, 2.4, 1.6]
      let pad = pads[pads.length - 1]
      for (const p of pads) {
        pad = p
        const total = wraps.reduce((sum, w) => sum + p * 2 + w.length * 3.7 + 4.4, 0)
        if (total <= avail) break
      }
      const rowHeights = wraps.map((w) => pad * 2 + w.length * 3.7 + 4.4)

      autoTable(doc, {
        startY: tableY,
        head: [['ITEM DESCRIPTION', 'UNIT PRICE', 'QTY', 'GST', 'TOTAL']],
        body: lines.map((line) => [
          '',
          amount(line.unit_price_paise),
          String(line.quantity),
          `${(line.gst_rate_bps / 100).toFixed(0)}%`,
          amount(line.total_paise),
        ]),
        theme: 'plain',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          fontStyle: 'bold',
          textColor: INK,
          valign: 'top',
          cellPadding: { top: pad, bottom: pad, left: 1, right: 1 },
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: GREEN,
          fontStyle: 'bold',
          fontSize: 7,
          valign: 'middle',
          minCellHeight: headH,
          cellPadding: { top: 2.4, bottom: 2.4, left: 1, right: 1 },
        },
        columnStyles: {
          0: { cellWidth: 80, halign: 'left', cellPadding: { top: pad, bottom: pad, left: 0, right: 1 } },
          1: { cellWidth: 28, halign: 'right' },
          2: { cellWidth: 16, halign: 'center' },
          3: { cellWidth: 20, halign: 'center', fontStyle: 'normal', textColor: BODY },
          4: { cellWidth: 30, halign: 'right', cellPadding: { top: pad, bottom: pad, left: 1, right: 0 } },
        },
        margin: { left: margin, right: margin, bottom: 0 },
        pageBreak: 'avoid',
        didParseCell: (data) => {
          if (data.section === 'head' && data.column.index === 0) data.cell.styles.cellPadding = { top: 2.4, bottom: 2.4, left: 0, right: 1 }
          if (data.section === 'head' && data.column.index === 4) data.cell.styles.cellPadding = { top: 2.4, bottom: 2.4, left: 1, right: 0 }
          if (data.section === 'body') {
            data.cell.styles.minCellHeight = rowHeights[data.row.index] ?? 0
            if (data.column.index === 0) data.cell.text = []
          }
        },
        didDrawCell: (data) => {
          const { x, y, width, height } = data.cell
          if (data.section === 'head') {
            doc.setDrawColor(...GREEN)
            doc.setLineWidth(0.35)
            doc.line(x, y, x + width, y)
            doc.line(x, y + height, x + width, y + height)
          }
          if (data.section === 'body' && data.column.index === 0) {
            const idx = data.row.index
            const nameLines = wraps[idx] ?? []
            doc.setFont('helvetica', 'bold')
            doc.setFontSize(8.5)
            doc.setTextColor(...INK)
            nameLines.forEach((txt, i) => doc.text(txt, x, y + pad + 3 + i * 3.7))
            const sub = lineSub(lines[idx])
            if (sub) {
              doc.setFont('helvetica', 'normal')
              doc.setFontSize(7)
              doc.setTextColor(...MUTED)
              doc.text(sub, x, y + pad + 3 + nameLines.length * 3.7 + 0.6)
            }
          }
        },
      })

      const tableEnd = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? tableLimit
      doc.setDrawColor(...GREEN)
      doc.setLineWidth(0.35)
      doc.line(margin, tableEnd, right, tableEnd)

      /* ---- Totals (right) ---- */
      let ty = tableEnd + 10
      summaryRows.forEach((row) => {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.setTextColor(...INK)
        doc.text(row.label.toUpperCase(), colX + 2, ty)
        doc.text(`${row.value < 0 ? '-' : ''}${amount(Math.abs(row.value))}`, right, ty, { align: 'right' })
        ty += 5.2
      })
      doc.setDrawColor(...INK)
      doc.setLineWidth(0.3)
      doc.line(colX + 2, ty - 2.8, right, ty - 2.8)
      ty += 2.2
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(...INK)
      doc.text('TOTAL DUE', colX + 2, ty)
      doc.setTextColor(...GREEN)
      doc.text(pdfMoney(invoice.total_paise), right, ty, { align: 'right' })

      /* ---- Amount in words (left) ---- */
      put(['AMOUNT IN WORDS'], margin, tableEnd + 10, 'bold', 7, GREEN)
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8.5)
      doc.setTextColor(...BODY)
      doc.text(doc.splitTextToSize(invoice.total_in_words || '', 80), margin, tableEnd + 15.5)

      /* ---- Blush footer band ---- */
      doc.setFillColor(...SOFT_GREEN)
      doc.rect(0, bandY, W, bandH, 'F')
      doc.setFillColor(...GOLD)
      doc.rect(0, bandY, W, 0.8, 'F')

      put(['Payment Method'], margin, bandY + 11, 'bold', 8, GREEN)
      bankRows.forEach(([key, value], i) => {
        const y = bandY + 17 + i * 4
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7.6)
        doc.setTextColor(...MUTED)
        doc.text(key, margin, y)
        doc.setTextColor(...INK)
        doc.text(value, margin + 25, y, { maxWidth: 45 })
      })

      const termsX = margin + 78
      put(['Terms & Conditions.'], termsX, bandY + 11, 'bold', 8, GREEN)
      if (footerText) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(6.8)
        doc.setTextColor(...BODY)
        doc.text(doc.splitTextToSize(footerText, 44), termsX, bandY + 16.5)
      }

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...MUTED)
      doc.text(`For ${sellerName || 'Seller'}`, right, bandY + 11, { align: 'right', maxWidth: 40 })
      doc.setDrawColor(...INK)
      doc.setLineWidth(0.3)
      doc.line(right - 38, bandY + 31, right, bandY + 31)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.setTextColor(...INK)
      doc.text(signatory || 'Authorised Signatory', right, bandY + 35.5, { align: 'right' })
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(...MUTED)
      doc.text('Authorised Signatory', right, bandY + 39, { align: 'right' })

      doc.save(`${invoice.invoice_number.replace(/[^\w-]/g, '-')}.pdf`)
    } catch (pdfError) {
      setError(pdfError instanceof Error ? pdfError.message : 'Could not create the invoice PDF.')
    } finally {
      setDownloading(false)
    }
  }

  function sendOnWhatsApp() {
    const digits = buyerPhone.replace(/\D/g, '')
    const phone = digits.length === 10 ? `91${digits}` : digits
    const message = `Hello ${buyerName}, your GST invoice ${invoice.invoice_number} is ready. Total: ${money(invoice.total_paise)}. Please contact us if you need help.`
    const target = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`
    window.open(target, '_blank', 'noopener,noreferrer')
  }

  /* ============================== SCREEN ============================== */
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Link href="/admin/invoices" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-navy-dark hover:text-green-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
            <ArrowLeft aria-hidden="true" size={16} /> Back to invoices
          </Link>
          <StatusBadge status="issued" label="Issued" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadPdf} disabled={downloading} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-green-primary px-4 text-sm font-medium text-white transition-colors hover:bg-green-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2 disabled:opacity-60">
            {downloading ? <LoaderCircle aria-hidden="true" size={16} className="animate-spin" /> : <Download aria-hidden="true" size={16} />}
            Download PDF
          </button>
          <button type="button" onClick={sendOnWhatsApp} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-silver bg-white px-4 text-sm font-medium text-navy-dark transition-colors hover:border-green-primary hover:bg-light-bg hover:text-green-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary">
            <MessageCircle aria-hidden="true" size={16} /> Send on WhatsApp
          </button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <article className="mx-auto w-full max-w-[210mm] overflow-hidden bg-white text-navy-dark shadow-[0_24px_70px_-28px_rgba(26,71,49,0.2)] ring-1 ring-silver print:shadow-none print:ring-0">
        <div className="h-1 bg-green-primary" />
        <div className="h-0.5 bg-gold-accent" />
        <div className="px-6 pt-10 sm:px-12">
          {/* Masthead */}
          <header className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div>
              {logoUrl ? (
                <NextImage src={logoUrl} alt="Business logo" width={170} height={80} unoptimized className="max-h-20 w-auto object-contain object-left" />
              ) : (
                <>
                  <p className="text-2xl font-bold">{sellerName || 'Seller'}</p>
                  {sellerTagline && <p className="text-[10px] font-bold uppercase tracking-wider text-green-secondary">{sellerTagline}</p>}
                </>
              )}
            </div>
            <div className="sm:w-[44%]">
              <h1 className="font-serif text-4xl font-semibold tracking-tight text-green-primary sm:text-[2.6rem]">TAX INVOICE</h1>
              <p className="mt-2 text-sm font-bold">{invoiceDateLabel}</p>
            </div>
          </header>

          {/* Address / To */}
          <section className="mt-10 grid gap-8 text-[13px] leading-6 text-slate-700 sm:grid-cols-[1fr_44%]">
            <div>
              <p className="font-bold text-green-primary">Office Address</p>
              <p className="font-bold">{sellerName || 'Seller'}</p>
              <p className="max-w-xs whitespace-pre-line">{sellerAddress}</p>
              <p className="mt-2">
                {sellerPhone && <>{sellerPhone}<br /></>}
                {sellerEmail && <>{sellerEmail}<br /></>}
                GSTIN: {sellerGstin || '—'}<br />
                PAN: {sellerPan || '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">To :</p>
              <p className="font-bold text-green-primary">{buyerBusiness || buyerName}</p>
              {buyerBusiness && <p>{buyerName}</p>}
              <p className="whitespace-pre-line">{buyerAddress || 'Address not provided'}</p>
              <p className="mt-2">
                {buyerPhone && <>Phone: {buyerPhone}<br /></>}
                GSTIN: {buyerGstin}
              </p>
            </div>
          </section>

          {/* Invoice number / total due */}
          <section className="mt-9 grid gap-6 sm:grid-cols-[1fr_44%]">
            <div>
              <p className="text-sm font-bold">Invoice Number</p>
              <p className="mt-1 text-base font-bold text-green-primary">{invoice.invoice_number}</p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Order {orderNumber}<br />
                Place of supply {placeLabel} · {supplyType}
              </p>
            </div>
            <div>
              <p className="text-sm font-bold">Total Due :</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums">{money(invoice.total_paise)}</p>
            </div>
          </section>

          {/* Items */}
          <section className="mt-9 overflow-x-auto">
            <p className="mb-2 text-xs text-slate-500">{lines.length} {lines.length === 1 ? 'line item' : 'line items'}</p>
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-y border-green-primary text-[11px] font-bold uppercase tracking-wider text-green-primary">
                  <th className="py-3 pr-3">#</th>
                  <th className="py-3 pr-3">Item description</th>
                  <th className="px-3 py-3 text-right">Unit price</th>
                  <th className="px-3 py-3 text-center">Qty</th>
                  <th className="px-3 py-3 text-center">GST</th>
                  <th className="py-3 pl-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={line.id} className="align-top text-[13px] font-bold">
                    <td className="py-5 pr-3 tabular-nums text-slate-500">{index + 1}</td>
                    <td className="py-5 pr-3">
                      {line.description}
                      {lineSub(line) && <span className="mt-1 block text-[11px] font-normal text-slate-500">{lineSub(line)}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-5 text-right tabular-nums">{money(line.unit_price_paise)}</td>
                    <td className="px-3 py-5 text-center tabular-nums">{line.quantity}</td>
                    <td className="px-3 py-5 text-center font-normal tabular-nums text-slate-700">{(line.gst_rate_bps / 100).toFixed(0)}%</td>
                    <td className="whitespace-nowrap py-5 pl-3 text-right tabular-nums">{money(line.total_paise)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={6} className="border-t border-green-primary" /></tr>
              </tfoot>
            </table>
          </section>

          {/* Totals */}
          <section className="mt-8 grid gap-8 pb-10 sm:grid-cols-[1fr_44%]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-green-primary">Amount in words</p>
              <p className="mt-2 text-[13px] italic leading-6 text-slate-700">{invoice.total_in_words}</p>
            </div>
            <dl className="space-y-2.5 text-xs font-bold uppercase tracking-wide">
              {summaryRows.map((row) => (
                <div key={row.label} className="flex justify-between gap-4 pl-1">
                  <dt>{row.label}</dt>
                  <dd className="tabular-nums">{row.value < 0 ? '−' : ''}{money(Math.abs(row.value))}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t border-silver pl-1 pt-3 text-sm">
                <dt>Total due</dt>
                <dd className="tabular-nums text-green-primary">{money(invoice.total_paise)}</dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Blush footer band */}
        <footer className="grid gap-8 bg-light-bg px-6 py-8 sm:grid-cols-[1.1fr_1fr_0.7fr] sm:px-12">
          <div>
            <p className="font-serif text-sm font-bold text-green-primary">Payment Method</p>
            <dl className="mt-2 space-y-0.5 text-xs">
              {bankRows.map(([k, v]) => (
                <div key={k} className="flex gap-3">
                  <dt className="w-24 shrink-0 text-green-secondary">{k}</dt>
                  <dd className="break-all">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <p className="font-serif text-sm font-bold text-green-primary">Terms &amp; Conditions</p>
            {footerText && <p className="mt-2 whitespace-pre-line text-[11px] leading-5 text-slate-700">{footerText}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-green-secondary">For {sellerName || 'Seller'}</p>
            <div className="mt-8 border-t border-silver pt-1.5">
              <p className="text-sm font-bold">{signatory || 'Authorised Signatory'}</p>
              <p className="text-[11px] text-green-secondary">Authorised Signatory</p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  )
}