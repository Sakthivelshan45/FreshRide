'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Check, Eye, EyeOff, FileText, MessageSquare, Pencil, Plus, Save, Star, Trash2, X,
} from 'lucide-react'
import type { FAQ, Testimonial } from '@/types/database'
import type { ContactPageContent } from '@/lib/validations/schemas'
import { fetchAdminMutation, type AdminToastMessage } from '@/lib/admin/admin-toast'

type ContentTab = 'contact' | 'faqs' | 'reviews'
type FaqFields = Pick<FAQ, 'question' | 'answer' | 'sort_order' | 'is_active'>
type TestimonialFields = Pick<Testimonial, 'name' | 'role' | 'content' | 'rating' | 'is_active' | 'is_demo'>

interface ContentEditorProps {
  initialFaqs: FAQ[]
  initialTestimonials: Testimonial[]
  initialContact: ContactPageContent
  loadError: string | null
}

const inputClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-silver bg-white px-3.5 py-2.5 text-sm text-navy-dark outline-none transition focus:border-green-primary focus:ring-2 focus:ring-green-primary/15'
const labelClass = 'block text-sm font-medium text-navy-dark'
const primaryButtonClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-green-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-secondary disabled:cursor-not-allowed disabled:opacity-60'
const secondaryButtonClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-silver bg-white px-4 py-2.5 text-sm font-medium text-navy-dark transition hover:border-green-primary hover:text-green-primary'

async function sendContentRequest(
  method: 'POST' | 'PATCH' | 'DELETE',
  body: unknown,
  successMessage: AdminToastMessage
) {
  const response = await fetchAdminMutation('/api/admin/content', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, successMessage)
  const result = await response.json() as { error?: string; item?: FAQ | Testimonial }
  if (!response.ok) throw new Error(result.error || 'Could not save your changes.')
  return result
}

function ContactFields({ values, onChange }: {
  values: ContactPageContent
  onChange: (field: keyof ContactPageContent, value: string) => void
}) {
  const field = (name: keyof ContactPageContent, label: string, multiline = false) => (
    <label key={name} className={labelClass}>
      {label}
      {multiline ? (
        <textarea
          className={`${inputClass} min-h-24 resize-y`}
          value={values[name]}
          onChange={(event) => onChange(name, event.target.value)}
          required
        />
      ) : (
        <input
          className={inputClass}
          value={values[name]}
          onChange={(event) => onChange(name, event.target.value)}
          required
        />
      )}
    </label>
  )

  return (
    <div className="space-y-7">
      <div>
        <h3 className="font-serif text-lg text-navy-dark">Page introduction</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {field('eyebrow', 'Small heading')}
          {field('headline', 'Main heading')}
          <div className="sm:col-span-2">{field('description', 'Introduction', true)}</div>
        </div>
      </div>

      <div>
        <h3 className="font-serif text-lg text-navy-dark">Contact details</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {field('contactEyebrow', 'Section label')}
          {field('contactTitle', 'Section heading')}
          {field('phoneLabel', 'Phone label')}
          {field('phone', 'Phone number')}
          {field('emailLabel', 'Email label')}
          {field('email', 'Email address')}
        </div>
      </div>

      <div>
        <h3 className="font-serif text-lg text-navy-dark">Office address</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {field('addressEyebrow', 'Section label')}
          {field('addressTitle', 'Section heading')}
          <div className="sm:col-span-2">{field('address', 'Full address', true)}</div>
          {field('directionsLabel', 'Directions button')}
        </div>
      </div>

      <div>
        <h3 className="font-serif text-lg text-navy-dark">Business enquiries</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {field('businessEyebrow', 'Section label')}
          {field('businessTitle', 'Section heading')}
          <div className="sm:col-span-2">{field('businessDescription', 'Description', true)}</div>
          {field('businessButtonLabel', 'Button label')}
        </div>
      </div>
    </div>
  )
}

function FaqForm({ initial, nextOrder, busy, onCancel, onSave }: {
  initial: FAQ | null
  nextOrder: number
  busy: boolean
  onCancel: () => void
  onSave: (fields: FaqFields) => Promise<void>
}) {
  const [question, setQuestion] = useState(initial?.question ?? '')
  const [answer, setAnswer] = useState(initial?.answer ?? '')
  const [sortOrder, setSortOrder] = useState(initial?.sort_order ?? nextOrder)
  const [isActive, setIsActive] = useState(initial?.is_active ?? true)

  return (
    <form
      className="mb-5 rounded-2xl border border-green-primary/20 bg-green-primary/[0.04] p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave({ question, answer, sort_order: sortOrder, is_active: isActive })
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${labelClass} sm:col-span-2`}>
          Question
          <input className={inputClass} value={question} onChange={(event) => setQuestion(event.target.value)} required maxLength={300} />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Answer
          <textarea className={`${inputClass} min-h-28 resize-y`} value={answer} onChange={(event) => setAnswer(event.target.value)} required maxLength={5000} />
        </label>
        <label className={labelClass}>
          Display order
          <input className={inputClass} type="number" min={0} value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value))} required />
        </label>
        <label className="flex min-h-11 items-center gap-3 self-end rounded-xl border border-silver bg-white px-3.5 text-sm text-navy-dark">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="h-4 w-4 accent-green-primary" />
          Visible on the website
        </label>
      </div>
      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={secondaryButtonClass} onClick={onCancel}><X size={16} /> Cancel</button>
        <button type="submit" className={primaryButtonClass} disabled={busy}><Save size={16} /> {busy ? 'Saving…' : 'Save FAQ'}</button>
      </div>
    </form>
  )
}

function TestimonialForm({ initial, busy, onCancel, onSave }: {
  initial: Testimonial | null
  busy: boolean
  onCancel: () => void
  onSave: (fields: TestimonialFields) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [role, setRole] = useState(initial?.role ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [rating, setRating] = useState(initial?.rating ?? 5)
  const [isActive, setIsActive] = useState(initial?.is_active ?? true)
  const [isDemo, setIsDemo] = useState(initial?.is_demo ?? false)

  return (
    <form
      className="mb-5 rounded-2xl border border-gold-accent/30 bg-gold-accent/[0.06] p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave({ name, role: role.trim() || null, content, rating, is_active: isActive, is_demo: isDemo })
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Customer name
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} />
        </label>
        <label className={labelClass}>
          Role or description
          <input className={inputClass} value={role} onChange={(event) => setRole(event.target.value)} maxLength={160} />
        </label>
        <label className={labelClass}>
          Rating
          <select className={inputClass} value={rating} onChange={(event) => setRating(Number(event.target.value))}>
            {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} {value === 1 ? 'star' : 'stars'}</option>)}
          </select>
        </label>
        <div className="flex flex-col justify-end gap-2 sm:flex-row sm:items-center sm:pb-2">
          <label className="flex items-center gap-2 text-sm text-navy-dark">
            <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="h-4 w-4 accent-green-primary" />
            Visible
          </label>
          <label className="flex items-center gap-2 text-sm text-navy-dark">
            <input type="checkbox" checked={isDemo} onChange={(event) => setIsDemo(event.target.checked)} className="h-4 w-4 accent-green-primary" />
            Sample review
          </label>
        </div>
        <label className={`${labelClass} sm:col-span-2`}>
          Review
          <textarea className={`${inputClass} min-h-28 resize-y`} value={content} onChange={(event) => setContent(event.target.value)} required maxLength={3000} />
        </label>
      </div>
      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={secondaryButtonClass} onClick={onCancel}><X size={16} /> Cancel</button>
        <button type="submit" className={primaryButtonClass} disabled={busy}><Save size={16} /> {busy ? 'Saving…' : 'Save review'}</button>
      </div>
    </form>
  )
}

export default function ContentEditor({
  initialFaqs,
  initialTestimonials,
  initialContact,
  loadError,
}: ContentEditorProps) {
  const [tab, setTab] = useState<ContentTab>('contact')
  const [faqs, setFaqs] = useState(initialFaqs)
  const [testimonials, setTestimonials] = useState(initialTestimonials)
  const [contact, setContact] = useState(initialContact)
  const [editingFaq, setEditingFaq] = useState<FAQ | null>(null)
  const [editingTestimonial, setEditingTestimonial] = useState<Testimonial | null>(null)
  const [faqFormOpen, setFaqFormOpen] = useState(false)
  const [testimonialFormOpen, setTestimonialFormOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'faq' | 'testimonial'
    id: string
    label: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(loadError)
  const [notice, setNotice] = useState<string | null>(null)
  const cancelDeleteButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!deleteTarget) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    cancelDeleteButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        setDeleteTarget(null)
        setError(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [deleteTarget, busy])

  const run = async (action: () => Promise<void>, successMessage: string) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await action()
      setNotice(successMessage)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong while saving.')
    } finally {
      setBusy(false)
    }
  }

  const saveFaq = async (fields: FaqFields) => run(async () => {
    const editing = editingFaq
    const result = await sendContentRequest(editing ? 'PATCH' : 'POST', editing
      ? { type: 'faq', id: editing.id, data: fields }
      : { type: 'faq', data: fields }, {
      title: editing ? 'FAQ updated' : 'FAQ added',
      description: `Question: ${fields.question}`,
    })
    const item = result.item as FAQ
    setFaqs((current) => editing
      ? current.map((faq) => faq.id === item.id ? item : faq).sort((a, b) => a.sort_order - b.sort_order)
      : [...current, item].sort((a, b) => a.sort_order - b.sort_order))
    setEditingFaq(null)
    setFaqFormOpen(false)
  }, 'FAQ saved successfully.')

  const saveTestimonial = async (fields: TestimonialFields) => run(async () => {
    const editing = editingTestimonial
    const result = await sendContentRequest(editing ? 'PATCH' : 'POST', editing
      ? { type: 'testimonial', id: editing.id, data: fields }
      : { type: 'testimonial', data: fields }, {
      title: editing ? 'Review updated' : 'Review added',
      description: `Review by ${fields.name} was ${editing ? 'updated' : 'added'}.`,
    })
    const item = result.item as Testimonial
    setTestimonials((current) => editing
      ? current.map((review) => review.id === item.id ? item : review)
      : [item, ...current])
    setEditingTestimonial(null)
    setTestimonialFormOpen(false)
  }, 'Review saved successfully.')

  const toggleFaq = (faq: FAQ) => run(async () => {
    const result = await sendContentRequest('PATCH', {
      type: 'faq',
      id: faq.id,
      data: { question: faq.question, answer: faq.answer, sort_order: faq.sort_order, is_active: !faq.is_active },
    }, {
      title: faq.is_active ? 'FAQ hidden' : 'FAQ published',
      description: faq.is_active ? 'This FAQ is no longer visible on the website.' : 'This FAQ is now visible on the website.',
    })
    const item = result.item as FAQ
    setFaqs((current) => current.map((entry) => entry.id === item.id ? item : entry))
  }, faq.is_active ? 'FAQ hidden from the website.' : 'FAQ published to the website.')

  const toggleTestimonial = (review: Testimonial) => run(async () => {
    const result = await sendContentRequest('PATCH', {
      type: 'testimonial',
      id: review.id,
      data: {
        name: review.name,
        role: review.role,
        content: review.content,
        rating: review.rating,
        is_active: !review.is_active,
        is_demo: review.is_demo,
      },
    }, {
      title: review.is_active ? 'Review hidden' : 'Review published',
      description: review.is_active ? 'This review is no longer visible on the website.' : 'This review is now visible on the website.',
    })
    const item = result.item as Testimonial
    setTestimonials((current) => current.map((entry) => entry.id === item.id ? item : entry))
  }, review.is_active ? 'Review hidden from the website.' : 'Review published to the website.')

  const deleteContent = (type: 'faq' | 'testimonial', id: string) => run(async () => {
    await sendContentRequest('DELETE', { type, id }, {
      title: type === 'faq' ? 'FAQ deleted' : 'Review deleted',
      description: type === 'faq' ? 'The FAQ was removed from the website.' : 'The review was removed from the website.',
    })
    if (type === 'faq') setFaqs((current) => current.filter((entry) => entry.id !== id))
    else setTestimonials((current) => current.filter((entry) => entry.id !== id))
    setDeleteTarget(null)
  }, type === 'faq' ? 'FAQ deleted.' : 'Review deleted.')

  const requestDelete = (type: 'faq' | 'testimonial', id: string, label: string) => {
    setError(null)
    setNotice(null)
    setDeleteTarget({ type, id, label })
  }

  const tabs: { id: ContentTab; label: string; icon: typeof FileText }[] = [
    { id: 'contact', label: 'Contact page', icon: FileText },
    { id: 'faqs', label: `FAQs (${faqs.length})`, icon: MessageSquare },
    { id: 'reviews', label: `Reviews (${testimonials.length})`, icon: Star },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <div className="mb-6 rounded-3xl bg-gradient-to-br from-navy-dark to-[#244b45] p-5 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-accent">Storefront</p>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl">Content management</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-white/70">Update the public contact page, FAQs and customer reviews from one place.</p>
          </div>
          <span className="w-fit rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white/80">Admin editor</span>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          {loadError}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error"><X size={18} /></button>
        </div>
      )}
      {notice && (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <Check size={17} /> {notice}
        </div>
      )}

      <div className="mb-5 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Content sections" className="flex min-w-max gap-2 rounded-2xl border border-silver bg-white p-2 shadow-sm">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => { setTab(id); setError(null); setNotice(null) }}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
                tab === id ? 'bg-navy-dark text-white shadow-sm' : 'text-green-secondary hover:bg-light-bg hover:text-navy-dark'
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'contact' && (
        <form
          className="rounded-3xl border border-silver bg-white p-4 shadow-sm sm:p-7"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await sendContentRequest('PATCH', { type: 'contact', data: contact }, {
                title: 'Contact page updated',
                description: 'Public contact page details were saved.',
              })
            }, 'Contact page saved successfully.')
          }}
        >
          <div className="mb-6 flex items-start gap-3 border-b border-silver pb-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-primary/10 text-green-primary"><FileText size={19} /></span>
            <div>
              <h2 className="font-serif text-xl text-navy-dark">Contact page details</h2>
              <p className="mt-1 text-sm leading-6 text-green-secondary">These values appear on the public contact page. Phone, email and directions links update automatically.</p>
            </div>
          </div>
          <ContactFields values={contact} onChange={(key, value) => setContact((current) => ({ ...current, [key]: value }))} />
          <div className="mt-7 flex justify-end border-t border-silver pt-5">
            <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full sm:w-auto`}><Save size={16} /> {busy ? 'Saving…' : 'Save contact page'}</button>
          </div>
        </form>
      )}

      {tab === 'faqs' && (
        <section className="rounded-3xl border border-silver bg-white p-4 shadow-sm sm:p-7">
          <div className="mb-5 flex flex-col gap-3 border-b border-silver pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-xl text-navy-dark">Frequently asked questions</h2>
              <p className="mt-1 text-sm text-green-secondary">Manage the questions shown on the homepage.</p>
            </div>
            {!faqFormOpen && !editingFaq && (
              <button type="button" className={`${primaryButtonClass} w-full sm:w-auto`} onClick={() => setFaqFormOpen(true)}><Plus size={17} /> Add FAQ</button>
            )}
          </div>
          {(faqFormOpen || editingFaq) && (
            <FaqForm
              key={editingFaq?.id ?? 'new'}
              initial={editingFaq}
              nextOrder={faqs.reduce((max, faq) => Math.max(max, faq.sort_order), 0) + 1}
              busy={busy}
              onCancel={() => { setFaqFormOpen(false); setEditingFaq(null) }}
              onSave={saveFaq}
            />
          )}
          {faqs.length === 0 ? (
            <p className="rounded-2xl bg-light-bg p-5 text-center text-sm text-green-secondary">No FAQs yet. Add one to show it on the homepage.</p>
          ) : (
            <div className="space-y-3">
              {faqs.map((faq) => (
                <article key={faq.id} className="flex flex-col gap-4 rounded-2xl border border-silver p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-light-bg px-2 py-1 text-[11px] font-semibold text-green-secondary">Order {faq.sort_order}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${faq.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {faq.is_active ? 'Published' : 'Hidden'}
                      </span>
                    </div>
                    <h3 className="break-words font-semibold leading-6 text-navy-dark">{faq.question}</h3>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-green-secondary">{faq.answer}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:shrink-0">
                    <button type="button" className={secondaryButtonClass} onClick={() => { setFaqFormOpen(false); setEditingFaq(faq) }} aria-label="Edit FAQ"><Pencil size={15} /> Edit</button>
                    <button type="button" className={secondaryButtonClass} onClick={() => void toggleFaq(faq)} aria-label={faq.is_active ? 'Hide FAQ' : 'Publish FAQ'}>{faq.is_active ? <EyeOff size={15} /> : <Eye size={15} />}{faq.is_active ? 'Hide' : 'Publish'}</button>
                    <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 text-sm font-medium text-red-700 transition hover:bg-red-50" onClick={() => requestDelete('faq', faq.id, faq.question)} aria-label="Delete FAQ"><Trash2 size={15} /> Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'reviews' && (
        <section className="rounded-3xl border border-silver bg-white p-4 shadow-sm sm:p-7">
          <div className="mb-5 flex flex-col gap-3 border-b border-silver pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-xl text-navy-dark">Customer reviews</h2>
              <p className="mt-1 text-sm text-green-secondary">Edit, publish or remove reviews shown on the homepage.</p>
            </div>
            {!testimonialFormOpen && !editingTestimonial && (
              <button type="button" className={`${primaryButtonClass} w-full sm:w-auto`} onClick={() => setTestimonialFormOpen(true)}><Plus size={17} /> Add review</button>
            )}
          </div>
          {(testimonialFormOpen || editingTestimonial) && (
            <TestimonialForm
              key={editingTestimonial?.id ?? 'new'}
              initial={editingTestimonial}
              busy={busy}
              onCancel={() => { setTestimonialFormOpen(false); setEditingTestimonial(null) }}
              onSave={saveTestimonial}
            />
          )}
          {testimonials.length === 0 ? (
            <p className="rounded-2xl bg-light-bg p-5 text-center text-sm text-green-secondary">No reviews yet. Add one to show it on the homepage.</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {testimonials.map((review) => (
                <article key={review.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-silver p-4 sm:p-5">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${review.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {review.is_active ? 'Published' : 'Hidden'}
                      </span>
                      {review.is_demo && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">Sample</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="font-semibold text-navy-dark">{review.name}</h3>
                      {review.role && <span className="text-sm text-green-secondary">{review.role}</span>}
                    </div>
                    <div className="mt-2 flex gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, index) => <Star key={index} size={15} className={index < review.rating ? 'fill-gold-accent text-gold-accent' : 'text-silver'} />)}
                    </div>
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-green-secondary">{review.content}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-silver pt-3">
                    <button type="button" className={secondaryButtonClass} onClick={() => { setTestimonialFormOpen(false); setEditingTestimonial(review) }} aria-label="Edit review"><Pencil size={15} /> Edit</button>
                    <button type="button" className={secondaryButtonClass} onClick={() => void toggleTestimonial(review)} aria-label={review.is_active ? 'Hide review' : 'Publish review'}>{review.is_active ? <EyeOff size={15} /> : <Eye size={15} />}{review.is_active ? 'Hide' : 'Publish'}</button>
                    <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 text-sm font-medium text-red-700 transition hover:bg-red-50" onClick={() => requestDelete('testimonial', review.id, review.name)} aria-label="Delete review"><Trash2 size={15} /> Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 cursor-default bg-navy-dark/60 backdrop-blur-sm"
            aria-label="Cancel deletion"
            disabled={busy}
            onClick={() => {
              setDeleteTarget(null)
              setError(null)
            }}
          />
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            aria-describedby="delete-dialog-description"
            className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-white/60 bg-white p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Trash2 size={21} />
            </div>
            <h2 id="delete-dialog-title" className="font-serif text-2xl text-navy-dark">
              Delete {deleteTarget.type === 'faq' ? 'FAQ' : 'review'}?
            </h2>
            <p id="delete-dialog-description" className="mt-2 break-words text-sm leading-6 text-green-secondary">
              You&apos;re about to permanently delete <span className="font-semibold text-navy-dark">{deleteTarget.label}</span>. This can&apos;t be undone.
            </p>
            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-5 text-red-800">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                ref={cancelDeleteButtonRef}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  setDeleteTarget(null)
                  setError(null)
                }}
              >
                Keep it
              </button>
              <button
                type="button"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
                onClick={() => void deleteContent(deleteTarget.type, deleteTarget.id)}
              >
                <Trash2 size={16} /> {busy ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
