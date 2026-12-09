'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Save, ArrowLeft, Loader2, Star, Trash2, ArrowUp, ArrowDown, Plus } from 'lucide-react'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'
import { productContentSchema, type ProductContent } from '@/lib/validations/schemas'
import type { Json } from '@/types/database'

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const MAX_PRODUCT_IMAGES = 10

type EditableImage = {
  id?: string
  url: string
  alt: string | null
  file?: File
  previewUrl?: string
}

export type AdminProductFormProduct = {
  id: string; name: string; slug: string
  hsn_code: string | null; gst_rate_bps: number | null
  short_description: string | null; description: string | null
  is_active: boolean; category: string | null; feature_tags: string[] | null
  product_content: Json | null
  product_variants: { id?: string; price: number; cost_price?: number | null; compare_price: number | null; stock: number; low_stock_threshold: number | null; is_active: boolean }[]
  product_images?: { id: string; url: string; alt: string | null; is_primary: boolean; sort_order: number }[]
}

type ContentField<T> = {
  key: keyof T
  label: string
  multiline?: boolean
}

function removeEmptyContentRows<T extends object>(items: T[] | undefined) {
  return items?.filter((item) =>
    Object.values(item).some((value) => typeof value === 'string' && value.trim().length > 0)
  )
}

function getProductContent(content: ProductContent): ProductContent | null {
  const cleanedContent: ProductContent = {
    highlights: removeEmptyContentRows(content.highlights),
    kit_contents: removeEmptyContentRows(content.kit_contents),
    how_to_use: removeEmptyContentRows(content.how_to_use),
    specifications: removeEmptyContentRows(content.specifications),
    audiences: removeEmptyContentRows(content.audiences),
    comparison: removeEmptyContentRows(content.comparison),
    faqs: removeEmptyContentRows(content.faqs),
  }
  return Object.values(cleanedContent).some((items) => items?.length) ? cleanedContent : null
}

function getValidationMessages(details: unknown) {
  if (Array.isArray(details)) {
    return details.flatMap((detail) => {
      if (typeof detail === 'string') return [detail]
      if (typeof detail !== 'object' || detail === null) return []

      const issue = detail as Record<string, unknown>
      return typeof issue.field === 'string' && typeof issue.message === 'string'
        ? [`${issue.field}: ${issue.message}`]
        : []
    })
  }

  if (typeof details === 'object' && details !== null) {
    return Object.entries(details).flatMap(([field, messages]) =>
      Array.isArray(messages)
        ? messages.filter((message): message is string => typeof message === 'string').map((message) => `${field}: ${message}`)
        : []
    )
  }

  return []
}

function ContentListEditor<T extends object>({
  title,
  description,
  items,
  fields,
  createItem,
  maxItems,
  onChange,
}: {
  title: string
  description: string
  items: T[]
  fields: ContentField<T>[]
  createItem: () => T
  maxItems: number
  onChange: (items: T[]) => void
}) {
  const updateField = (index: number, key: keyof T, value: string) => {
    onChange(items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [key]: value } : item
    ))
  }

  return (
    <section className="space-y-3 border-t border-silver pt-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-navy-dark">{title}</h3>
          <p className="mt-1 text-xs text-green-secondary">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...items, createItem()])}
          disabled={items.length >= maxItems}
          className="btn-outline min-h-10 shrink-0 justify-center disabled:opacity-50"
        >
          <Plus size={14} /> Add {title.toLowerCase().replace(/s$/, '')}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-silver px-4 py-3 text-xs text-slate-500">
          No content added. This section will stay hidden on the product page.
        </p>
      ) : items.map((item, index) => (
        <div key={index} className="space-y-3 rounded-lg border border-silver bg-light-bg p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-green-secondary">
              {title.replace(/s$/, '')} {index + 1}
            </p>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}
              className="inline-flex min-h-10 items-center gap-1 rounded px-2 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
              aria-label={`Remove ${title.toLowerCase().replace(/s$/, '')} ${index + 1}`}
            >
              <Trash2 size={14} /> Remove
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => {
              const value = item[field.key]
              const fieldId = `product-content-${String(field.key)}-${index}`
              return (
                <div key={String(field.key)} className={field.multiline ? 'sm:col-span-2' : undefined}>
                  <label htmlFor={fieldId} className={labelClass}>{field.label}</label>
                  {field.multiline ? (
                    <textarea
                      id={fieldId}
                      value={typeof value === 'string' ? value : ''}
                      onChange={(event) => updateField(index, field.key, event.target.value)}
                      className={`${inputClass} resize-y`}
                      rows={3}
                      maxLength={field.key === 'answer' ? 1000 : 240}
                    />
                  ) : (
                    <input
                      id={fieldId}
                      value={typeof value === 'string' ? value : ''}
                      onChange={(event) => updateField(index, field.key, event.target.value)}
                      className={inputClass}
                      maxLength={field.key === 'icon' ? 32 : 180}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </section>
  )
}

const inputClass = 'w-full border border-silver px-4 py-2.5 text-sm focus:outline-none focus:border-green-primary bg-white'
const labelClass = 'block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide'

export default function ProductForm({
  product,
  canEditCosts = false,
}: {
  product?: AdminProductFormProduct
  canEditCosts?: boolean
}) {
  const router = useRouter()
  const isEdit = !!product
  const variant = product?.product_variants?.[0]

  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const parsedContent = productContentSchema.safeParse(product?.product_content)
  const [content, setContent] = useState<ProductContent>(() => parsedContent.success ? parsedContent.data : {})
  const [replaceInvalidContent, setReplaceInvalidContent] = useState(false)
  const [images, setImages] = useState<EditableImage[]>(() =>
    (product?.product_images ?? [])
      .slice()
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
      .map(({ id, url, alt }) => ({ id, url, alt }))
  )
  const [imageUrlInput, setImageUrlInput] = useState('')
  const previewUrls = useRef(new Set<string>())

  useEffect(() => {
    const objectUrls = previewUrls.current
    return () => {
      objectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const [form, setForm] = useState({
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    short_description: product?.short_description ?? '',
    description: product?.description ?? '',
    category: product?.category ?? '',
    feature_tags: product?.feature_tags?.join(', ') ?? '',
    is_active: product?.is_active ?? true,
    price: variant?.price ?? 0,
    cost_price: variant?.cost_price == null ? '' : String(variant.cost_price),
    compare_price: variant?.compare_price ?? '',
    stock: variant?.stock ?? 0,
    low_stock_threshold: variant?.low_stock_threshold ?? 10,
    hsn_code: product?.hsn_code ?? '',
    gst_rate_percent: product?.gst_rate_bps == null ? '' : String(product.gst_rate_bps / 100),
  })

  const set = (field: string, value: string | boolean | number) =>
    setForm(f => ({ ...f, [field]: value }))

  const autoSlug = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    if (images.length + files.length > MAX_PRODUCT_IMAGES) {
      setError(`A product can have up to ${MAX_PRODUCT_IMAGES} images.`)
      return
    }

    const invalidFile = files.find((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    if (invalidFile) {
      setError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    const oversizedFile = files.find((file) => file.size === 0 || file.size > MAX_IMAGE_SIZE)
    if (oversizedFile) {
      setError('Image must be larger than 0 bytes and no more than 5 MB.')
      return
    }

    setError('')
    const additions = files.map((file) => {
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      return { url: '', alt: null, file, previewUrl }
    })
    setImages((current) => [...current, ...additions])
  }

  const addImageUrl = () => {
    const url = imageUrlInput.trim()
    if (!url) return
    if (!url.startsWith('/') && !/^https?:\/\//i.test(url)) {
      setError('Enter an image URL beginning with / or https://.')
      return
    }
    if (images.length >= MAX_PRODUCT_IMAGES) {
      setError(`A product can have up to ${MAX_PRODUCT_IMAGES} images.`)
      return
    }
    setError('')
    setImages((current) => [...current, { url, alt: null }])
    setImageUrlInput('')
  }

  const removeImage = (index: number) => {
    const image = images[index]
    if (image?.previewUrl) {
      URL.revokeObjectURL(image.previewUrl)
      previewUrls.current.delete(image.previewUrl)
    }
    setImages((current) => current.filter((_, currentIndex) => currentIndex !== index))
  }

  const moveImageTo = (index: number, targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= images.length) return
    setImages((current) => {
      const reordered = [...current]
      const [image] = reordered.splice(index, 1)
      reordered.splice(targetIndex, 0, image)
      return reordered
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (
      !parsedContent.success &&
      product?.product_content !== null &&
      product?.product_content !== undefined &&
      !replaceInvalidContent
    ) {
      setError('Confirm that you want to replace the invalid saved product content before saving.')
      return
    }
    setSaving(true)
    setError('')

    const url = isEdit ? `/api/admin/products/${product.id}` : '/api/admin/products'
    const method = isEdit ? 'PATCH' : 'POST'

    try {
      const savedImages: { id?: string; url: string; alt: string | null }[] = []
      for (const image of images) {
        let url = image.url
        if (image.file) {
          setUploadingImage(true)
          const uploadForm = new FormData()
          uploadForm.set('file', image.file)
          const uploadResponse = await fetch('/api/admin/products/upload-image', {
            method: 'POST',
            body: uploadForm,
          })
          const uploadResult: unknown = await uploadResponse.json()
          const uploadData =
            typeof uploadResult === 'object' && uploadResult !== null
              ? (uploadResult as Record<string, unknown>)
              : {}

          if (!uploadResponse.ok || typeof uploadData.url !== 'string') {
            setError(
              typeof uploadData.error === 'string'
                ? uploadData.error
                : `Could not upload image (HTTP ${uploadResponse.status}). Please try again.`
            )
            return
          }
          url = uploadData.url
        }
        savedImages.push({
          ...(image.id ? { id: image.id } : {}),
          url,
          alt: image.alt,
        })
      }

      const payload = {
        ...form,
        images: savedImages,
        product_content: getProductContent(content),
        feature_tags: form.feature_tags.split(',').map(t => t.trim()).filter(Boolean),
        price: Number(form.price),
        ...(canEditCosts ? { cost_price: form.cost_price === '' ? null : Number(form.cost_price) } : {}),
        compare_price: form.compare_price ? Number(form.compare_price) : null,
        stock: Number(form.stock),
        low_stock_threshold: Number(form.low_stock_threshold),
        hsn_code: form.hsn_code.trim() || null,
        gst_rate_percent: form.gst_rate_percent === '' ? null : Number(form.gst_rate_percent),
      }

      const res = await fetchAdminMutation(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, {
        title: method === 'POST' ? 'Product created' : 'Product updated',
        description: method === 'POST'
          ? `${form.name} was added to the catalog.`
          : `Details for ${form.name} were updated.`,
      })
      const responseText = await res.text()
      let data: { success?: boolean; error?: string; details?: unknown } | null = null

      if (responseText) {
        try {
          const parsed: unknown = JSON.parse(responseText)
          if (typeof parsed === 'object' && parsed !== null) {
            const response = parsed as Record<string, unknown>
            data = {
              success: response.success === true,
              error: typeof response.error === 'string' ? response.error : undefined,
              details: response.details,
            }
          }
        } catch {
          // Use the HTTP status below when the server response is not JSON.
        }
      }

      if (!res.ok || !data?.success) {
        const detailMessages = getValidationMessages(data?.details)
        setError([
          data?.error ?? `Could not save product (HTTP ${res.status}). Please try again.`,
          ...detailMessages,
        ].join('\n'))
        return
      }

      setSuccess(true)
      setTimeout(() => router.push('/admin/products'), 800)
    } catch (err) {
      console.error('Product submission failed:', err)
      setError('Could not reach the server. Please try again.')
    } finally {
      setUploadingImage(false)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && <div role="alert" className="whitespace-pre-line border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {success && <div className="bg-green-50 border border-green-200 text-green-700 p-4 text-sm">✅ Saved! Redirecting...</div>}
      {!parsedContent.success && product?.product_content !== null && product?.product_content !== undefined && (
        <div className="border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
          <p>Saved product content is invalid and was not loaded. To replace it, confirm below and add the content again.</p>
          <label className="mt-3 inline-flex min-h-10 items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={replaceInvalidContent}
              onChange={(event) => setReplaceInvalidContent(event.target.checked)}
              className="h-4 w-4 accent-green-primary"
            />
            Replace invalid saved content on save
          </label>
        </div>
      )}

      {/* Basic Info */}
      <div className="bg-white border border-silver p-6 space-y-4">
        <h2 className="font-medium text-navy-dark border-b border-silver pb-3">Basic Information</h2>

        <div>
          <label className={labelClass}>Product Name *</label>
          <input value={form.name} onChange={e => { set('name', e.target.value); if (!isEdit) set('slug', autoSlug(e.target.value)) }}
            className={inputClass} required />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Slug (URL) *</label>
            <input value={form.slug} onChange={e => set('slug', autoSlug(e.target.value))}
              className={inputClass} required placeholder="product-name-here" />
            <p className="text-[11px] text-green-secondary mt-1">URL: /products/{form.slug || 'your-slug'}</p>
          </div>
          <div>
            <label className={labelClass}>Category</label>
            <select value={form.category} onChange={e => set('category', e.target.value)} className={inputClass}>
              <option value="">Select category</option>
              {['Sleep', 'Comfort', 'Bedding', 'Hygiene'].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>Short Description</label>
          <input value={form.short_description} onChange={e => set('short_description', e.target.value)}
            className={inputClass} placeholder="One line summary shown on product cards" />
        </div>

        <div>
          <label className={labelClass}>Full Description</label>
          <textarea value={form.description} onChange={e => set('description', e.target.value)}
            className={`${inputClass} resize-none`} rows={4} placeholder="Detailed product description..." />
        </div>

        <div>
          <label className={labelClass}>Feature Tags <span className="text-green-secondary normal-case">(comma separated)</span></label>
          <input value={form.feature_tags} onChange={e => set('feature_tags', e.target.value)}
            className={inputClass} placeholder="e.g. Lightweight, Washable, Travel Case" />
        </div>
      </div>

      <div className="bg-white border border-silver p-6 space-y-4">
        <div>
          <h2 className="font-medium text-navy-dark">Product page content</h2>
          <p className="mt-1 text-xs text-green-secondary">
            All fields are optional. Only completed content will appear on the product page.
          </p>
        </div>
        <ContentListEditor<NonNullable<ProductContent['highlights']>[number]>
          title="Highlights"
          description="Short product benefits; up to 6."
          items={content.highlights ?? []}
          fields={[
            { key: 'title', label: 'Highlight' },
            { key: 'description', label: 'Description', multiline: true },
            { key: 'icon', label: 'Icon key (optional)' },
          ]}
          createItem={() => ({ title: '', description: '' })}
          maxItems={6}
          onChange={(highlights) => setContent((current) => ({ ...current, highlights: highlights.length ? highlights : undefined }))}
        />
        <ContentListEditor<NonNullable<ProductContent['kit_contents']>[number]>
          title="Kit contents"
          description="Items included in the kit; optional size and material are shown only when entered."
          items={content.kit_contents ?? []}
          fields={[
            { key: 'name', label: 'Item name' },
            { key: 'description', label: 'Description', multiline: true },
            { key: 'size', label: 'Size (optional)' },
            { key: 'material', label: 'Material (optional)' },
          ]}
          createItem={() => ({ name: '', description: '' })}
          maxItems={8}
          onChange={(kit_contents) => setContent((current) => ({ ...current, kit_contents: kit_contents.length ? kit_contents : undefined }))}
        />
        <ContentListEditor<NonNullable<ProductContent['how_to_use']>[number]>
          title="How-to steps"
          description="Usage instructions; up to 4 steps."
          items={content.how_to_use ?? []}
          fields={[
            { key: 'title', label: 'Step title' },
            { key: 'description', label: 'Instructions', multiline: true },
          ]}
          createItem={() => ({ title: '', description: '' })}
          maxItems={4}
          onChange={(how_to_use) => setContent((current) => ({ ...current, how_to_use: how_to_use.length ? how_to_use : undefined }))}
        />
        <ContentListEditor<NonNullable<ProductContent['specifications']>[number]>
          title="Specifications"
          description="Add only verified product details such as size, weight, or care."
          items={content.specifications ?? []}
          fields={[
            { key: 'label', label: 'Specification' },
            { key: 'value', label: 'Value' },
          ]}
          createItem={() => ({ label: '', value: '' })}
          maxItems={20}
          onChange={(specifications) => setContent((current) => ({ ...current, specifications: specifications.length ? specifications : undefined }))}
        />
        <ContentListEditor<NonNullable<ProductContent['audiences']>[number]>
          title="Audience cards"
          description="Describe who the product is for; up to 8."
          items={content.audiences ?? []}
          fields={[
            { key: 'title', label: 'Audience' },
            { key: 'description', label: 'Description', multiline: true },
          ]}
          createItem={() => ({ title: '', description: '' })}
          maxItems={8}
          onChange={(audiences) => setContent((current) => ({ ...current, audiences: audiences.length ? audiences : undefined }))}
        />
        <ContentListEditor<NonNullable<ProductContent['comparison']>[number]>
          title="Comparison rows"
          description="Enter a factual, product-specific comparison; up to 10 rows."
          items={content.comparison ?? []}
          fields={[
            { key: 'factor', label: 'Comparison point' },
            { key: 'fresh_ride', label: 'Fresh Ride kit' },
            { key: 'other_bedding', label: 'Other bedding' },
          ]}
          createItem={() => ({ factor: '', fresh_ride: '', other_bedding: '' })}
          maxItems={10}
          onChange={(comparison) => setContent((current) => ({ ...current, comparison: comparison.length ? comparison : undefined }))}
        />
        <ContentListEditor<NonNullable<ProductContent['faqs']>[number]>
          title="FAQs"
          description="Frequently asked questions; up to 8."
          items={content.faqs ?? []}
          fields={[
            { key: 'question', label: 'Question' },
            { key: 'answer', label: 'Answer', multiline: true },
          ]}
          createItem={() => ({ question: '', answer: '' })}
          maxItems={8}
          onChange={(faqs) => setContent((current) => ({ ...current, faqs: faqs.length ? faqs : undefined }))}
        />
      </div>

      {/* Pricing & Stock */}
      <div className="bg-white border border-silver p-6 space-y-4">
        <h2 className="font-medium text-navy-dark border-b border-silver pb-3">Pricing & Stock</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={labelClass}>Price (₹) *</label>
            <input type="number" min="0" step="0.01" value={form.price} onChange={e => set('price', e.target.value)}
              className={inputClass} placeholder="0 = Coming Soon" />
            <p className="text-[11px] text-green-secondary mt-1">Set 0 to show &quot;Price Coming Soon&quot;</p>
          </div>
          <div>
            <label className={labelClass}>MRP / Compare Price (₹)</label>
            <input type="number" min="0" step="0.01" value={form.compare_price} onChange={e => set('compare_price', e.target.value)}
              className={inputClass} placeholder="Optional strike-through price" />
          </div>
          {canEditCosts && <div>
            <label className={labelClass}>Purchase cost (₹)</label>
            <input type="number" min="0" step="0.01" value={form.cost_price} onChange={e => set('cost_price', e.target.value)}
              className={inputClass} placeholder="Needed for profit estimates" />
            <p className="mt-1 text-[11px] text-green-secondary">Current cost per unit; historical profit is approximate.</p>
          </div>}
          <div>
            <label className={labelClass}>Stock (units)</label>
            <input type="number" min="0" value={form.stock} onChange={e => set('stock', e.target.value)}
              className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Low-stock threshold (units)</label>
            <input type="number" min="0" value={form.low_stock_threshold} onChange={e => set('low_stock_threshold', e.target.value)}
              className={inputClass} />
          </div>
        </div>
      </div>

      <div className="bg-white border border-silver p-6 space-y-4">
        <h2 className="font-medium text-navy-dark border-b border-silver pb-3">GST classification</h2>
        <p className="text-sm text-amber-800" role="status">
          {!form.hsn_code.trim() || form.gst_rate_percent === ''
            ? 'Set HSN and GST rate before issuing an invoice. Confirm both with your CA.'
            : 'HSN and GST rate are configured for this product.'}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="product-hsn" className={labelClass}>HSN code</label>
            <input
              id="product-hsn"
              value={form.hsn_code}
              onChange={(event) => set('hsn_code', event.target.value)}
              className={inputClass}
              maxLength={20}
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="product-gst-rate" className={labelClass}>GST rate (%)</label>
            <input
              id="product-gst-rate"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.gst_rate_percent}
              onChange={(event) => set('gst_rate_percent', event.target.value)}
              className={inputClass}
              placeholder="Leave empty until confirmed"
            />
          </div>
        </div>
      </div>

      {/* Product gallery */}
      <div className="bg-white border border-silver p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-silver pb-3">
          <h2 className="font-medium text-navy-dark">Product Gallery</h2>
          <span className="text-xs text-green-secondary">{images.length} / {MAX_PRODUCT_IMAGES} images</span>
        </div>
        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((image, index) => (
              <div key={image.id ?? image.previewUrl ?? `${image.url}-${index}`} className="overflow-hidden border border-silver bg-white">
                <div className="relative aspect-square bg-light-bg">
                  <Image
                    src={image.previewUrl || image.url}
                    alt={image.alt || `${form.name || 'Product'} image ${index + 1}`}
                    fill
                    unoptimized={Boolean(image.previewUrl)}
                    sizes="(max-width: 640px) 50vw, 33vw"
                    className="object-contain p-2"
                  />
                  {index === 0 && (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 bg-green-primary px-2 py-1 text-[10px] font-semibold text-white">
                      <Star size={10} fill="currentColor" /> Main image
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1 p-2">
                  {index > 0 ? (
                    <button type="button" onClick={() => moveImageTo(index, 0)} disabled={saving} className="text-xs font-medium text-green-secondary hover:text-green-primary">
                      Set as main
                    </button>
                  ) : <span className="text-xs text-green-secondary">Main image</span>}
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label="Move image up" onClick={() => moveImageTo(index, index - 1)} disabled={saving || index === 0} className="rounded p-1 text-green-secondary hover:bg-light-bg disabled:opacity-30">
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" aria-label="Move image down" onClick={() => moveImageTo(index, index + 1)} disabled={saving || index === images.length - 1} className="rounded p-1 text-green-secondary hover:bg-light-bg disabled:opacity-30">
                      <ArrowDown size={14} />
                    </button>
                    <button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => removeImage(index)} disabled={saving} className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div>
          <label htmlFor="product-image-file" className={labelClass}>Upload image files</label>
          <input
            id="product-image-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleImageChange}
            className={inputClass}
            disabled={saving || images.length >= MAX_PRODUCT_IMAGES}
          />
          <p className="text-[11px] text-green-secondary mt-1">
            Add up to {MAX_PRODUCT_IMAGES} JPEG, PNG, or WebP images; maximum 5 MB each. The first image is the main image.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="product-image-url" className="sr-only">Image URL</label>
          <input
            id="product-image-url"
            value={imageUrlInput}
            onChange={e => setImageUrlInput(e.target.value)}
            className={inputClass}
            placeholder="/images/product.jpg or https://..."
            disabled={saving || images.length >= MAX_PRODUCT_IMAGES}
          />
          <button type="button" onClick={addImageUrl} disabled={saving || images.length >= MAX_PRODUCT_IMAGES || !imageUrlInput.trim()} className="btn-outline shrink-0 justify-center">
            <Plus size={15} /> Add image URL
          </button>
        </div>
      </div>

      {/* Status */}
      <div className="bg-white border border-silver p-6">
        <h2 className="font-medium text-navy-dark border-b border-silver pb-3 mb-4">Visibility</h2>
        <label className="flex items-center gap-3 cursor-pointer">
          <div
            onClick={() => set('is_active', !form.is_active)}
            className={`w-11 h-6 rounded-full transition-colors relative ${form.is_active ? 'bg-green-primary' : 'bg-silver'}`}
          >
            <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${form.is_active ? 'left-6' : 'left-1'}`} />
          </div>
          <span className="text-sm font-medium text-navy-dark">
            {form.is_active ? 'Active — visible on store' : 'Hidden — not shown on store'}
          </span>
        </label>
      </div>

      {/* Submit */}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={saving || success} className="btn-primary disabled:opacity-60">
          {saving ? <><Loader2 size={16} className="animate-spin" /> {uploadingImage ? 'Uploading images...' : 'Saving...'}</> : <><Save size={16} /> {isEdit ? 'Save Changes' : 'Create Product'}</>}
        </button>
        <Link href="/admin/products" className="text-sm text-green-secondary hover:text-navy-dark flex items-center gap-1">
          <ArrowLeft size={14} /> Cancel
        </Link>
      </div>
    </form>
  )
}
