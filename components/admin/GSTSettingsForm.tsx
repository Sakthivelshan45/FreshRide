'use client'

import { useState } from 'react'
import { LoaderCircle, Save, Upload } from 'lucide-react'
import Image from 'next/image'
import type { Database, Json } from '@/types/database'
import { INDIAN_STATES } from '@/lib/gst/indian-states'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'

type SettingsRow = Database['public']['Tables']['gst_settings']['Row']
type BankDetails = {
  account_holder: string
  account_number: string
  ifsc: string
  bank_name: string
  branch: string
}
type FormState = {
  legal_business_name: string
  trade_name: string
  gstin: string
  pan: string
  registered_address: string
  state_code: string
  state_name: string
  phone: string
  email: string
  logo_path: string
  bank_details: BankDetails
  invoice_prefix: string
  credit_note_prefix: string
  terms: string
  notes: string
  authorised_signatory_name: string
  product_prices_include_gst: boolean
  shipping_gst_rate_percent: string
  shipping_prices_include_gst: boolean
  shipping_hsn_code: string
}

const EMPTY_BANK: BankDetails = {
  account_holder: '',
  account_number: '',
  ifsc: '',
  bank_name: '',
  branch: '',
}
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

function readBankDetails(value: Json | null): BankDetails {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return EMPTY_BANK
  const record = value as Record<string, Json | undefined>
  const read = (key: keyof BankDetails) => typeof record[key] === 'string' ? record[key] as string : ''
  return {
    account_holder: read('account_holder'),
    account_number: read('account_number'),
    ifsc: read('ifsc'),
    bank_name: read('bank_name'),
    branch: read('branch'),
  }
}

function nullable(value: string) {
  return value.trim() || null
}

export default function GSTSettingsForm({
  initial,
  initialLogoUrl,
}: {
  initial: SettingsRow | null
  initialLogoUrl: string | null
}) {
  const [form, setForm] = useState<FormState>({
    legal_business_name: initial?.legal_business_name ?? '',
    trade_name: initial?.trade_name ?? '',
    gstin: initial?.gstin ?? '',
    pan: initial?.pan ?? '',
    registered_address: initial?.registered_address ?? '',
    state_code: initial?.state_code ?? '',
    state_name: initial?.state_name ?? '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    logo_path: initial?.logo_path ?? '',
    bank_details: readBankDetails(initial?.bank_details ?? null),
    invoice_prefix: initial?.invoice_prefix ?? 'FR',
    credit_note_prefix: initial?.credit_note_prefix ?? 'CN',
    terms: initial?.terms ?? '',
    notes: initial?.notes ?? '',
    authorised_signatory_name: initial?.authorised_signatory_name ?? '',
    product_prices_include_gst: initial?.product_prices_include_gst ?? false,
    shipping_gst_rate_percent:
      initial?.shipping_gst_rate_bps == null ? '' : String(initial.shipping_gst_rate_bps / 100),
    shipping_prices_include_gst: initial?.shipping_prices_include_gst ?? false,
    shipping_hsn_code: initial?.shipping_hsn_code ?? '',
  })
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [gstinError, setGstinError] = useState('')
  const [message, setMessage] = useState('')

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))
  const setBank = (key: keyof BankDetails, value: string) =>
    setForm((current) => ({
      ...current,
      bank_details: { ...current.bank_details, [key]: value },
    }))

  async function uploadLogo(file: File | undefined) {
    if (!file) return
    setError('')
    setMessage('')
    setUploading(true)
    try {
      const body = new FormData()
      body.set('file', file)
      const response = await fetchAdminMutation('/api/admin/settings/gst/logo', { method: 'POST', body }, {
        title: 'Logo uploaded',
        description: 'Save the settings to use it on invoices.',
      })
      const result = await response.json() as { path?: string; signedUrl?: string; error?: string }
      if (!response.ok || !result.path || !result.signedUrl) {
        throw new Error(result.error || 'Could not upload the business logo.')
      }
      setField('logo_path', result.path)
      setLogoUrl(result.signedUrl)
      setMessage('Logo uploaded. Save the settings to use it on invoices.')
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Could not upload the business logo.')
    } finally {
      setUploading(false)
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')

    const body = {
      ...form,
      legal_business_name: nullable(form.legal_business_name),
      trade_name: nullable(form.trade_name),
      gstin: nullable(form.gstin)?.toUpperCase() ?? null,
      pan: nullable(form.pan)?.toUpperCase() ?? null,
      registered_address: nullable(form.registered_address),
      state_code: nullable(form.state_code),
      state_name: nullable(form.state_name),
      phone: nullable(form.phone),
      email: nullable(form.email),
      logo_path: nullable(form.logo_path),
      bank_details: {
        account_holder: nullable(form.bank_details.account_holder),
        account_number: nullable(form.bank_details.account_number),
        ifsc: nullable(form.bank_details.ifsc)?.toUpperCase() ?? null,
        bank_name: nullable(form.bank_details.bank_name),
        branch: nullable(form.bank_details.branch),
      },
      invoice_prefix: form.invoice_prefix.trim().toUpperCase(),
      credit_note_prefix: form.credit_note_prefix.trim().toUpperCase(),
      terms: nullable(form.terms),
      notes: nullable(form.notes),
      authorised_signatory_name: nullable(form.authorised_signatory_name),
      shipping_gst_rate_percent:
        form.shipping_gst_rate_percent.trim() === '' ? null : Number(form.shipping_gst_rate_percent),
      shipping_hsn_code: nullable(form.shipping_hsn_code),
    }

    const gstin = nullable(form.gstin)?.toUpperCase() ?? ''
    if (gstin && !GSTIN_PATTERN.test(gstin)) {
      setGstinError('Enter a valid 15-character GSTIN: state code, PAN, entity code, Z, and checksum. Do not include spaces or a “GSTIN:” label.')
      setError('')
      setSaving(false)
      return
    }
    if (gstin && form.state_code && gstin.slice(0, 2) !== form.state_code) {
      setGstinError('The first two GSTIN digits must match the registered state code.')
      setError('')
      setSaving(false)
      return
    }
    setGstinError('')

    try {
      const response = await fetchAdminMutation('/api/admin/settings/gst', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, {
        title: 'Business and GST details saved',
        description: 'Invoice, tax, and business details were updated.',
      })
      const result = await response.json() as { error?: string; details?: Record<string, string[]> }
      if (!response.ok) {
        const detail = Object.values(result.details ?? {}).flat()[0]
        throw new Error(detail || result.error || 'Could not save business and GST settings.')
      }
      setMessage('Business and GST settings saved.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save business and GST settings.')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 py-2 text-sm text-[#183628] outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15'
  const labelClass = 'block text-sm font-medium text-[#183628]'

  return (
    <form onSubmit={save} className="space-y-6">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" aria-live="polite" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}

      <section className="rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-[#183628]">Business details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>Legal business name
            <input className={inputClass} value={form.legal_business_name ?? ''} onChange={(event) => setField('legal_business_name', event.target.value)} />
          </label>
          <label className={labelClass}>Trade name
            <input className={inputClass} value={form.trade_name ?? ''} onChange={(event) => setField('trade_name', event.target.value)} />
          </label>
          <label className={labelClass}>GSTIN
            <input
              className={inputClass}
              value={form.gstin ?? ''}
              onChange={(event) => {
                setField('gstin', event.target.value.toUpperCase())
                setGstinError('')
              }}
              maxLength={15}
              autoComplete="off"
              aria-invalid={Boolean(gstinError)}
              aria-describedby={gstinError ? 'gstin-error' : 'gstin-hint'}
            />
            <span id="gstin-hint" className="mt-1 block text-xs font-normal text-slate-500">15 characters, no spaces. The first two digits must match the registered state.</span>
            {gstinError && <span id="gstin-error" role="alert" className="mt-1 block text-xs font-normal text-red-700">{gstinError}</span>}
          </label>
          <label className={labelClass}>PAN
            <input className={inputClass} value={form.pan ?? ''} onChange={(event) => setField('pan', event.target.value.toUpperCase())} maxLength={10} autoComplete="off" />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Registered address
            <textarea className={`${inputClass} min-h-24`} value={form.registered_address ?? ''} onChange={(event) => setField('registered_address', event.target.value)} rows={3} />
          </label>
          <label className={labelClass}>State
            <select
              className={inputClass}
              value={form.state_code ?? ''}
              onChange={(event) => {
                const state = INDIAN_STATES.find((item) => item.code === event.target.value)
                setForm((current) => ({
                  ...current,
                  state_code: state?.code ?? '',
                  state_name: state?.name ?? '',
                }))
              }}
            >
              <option value="">Select a state or union territory</option>
              {INDIAN_STATES.map((state) => <option key={state.code} value={state.code}>{state.code} — {state.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>Phone
            <input className={inputClass} type="tel" value={form.phone ?? ''} onChange={(event) => setField('phone', event.target.value)} />
          </label>
          <label className={labelClass}>Email
            <input className={inputClass} type="email" value={form.email ?? ''} onChange={(event) => setField('email', event.target.value)} />
          </label>
          <label className={labelClass}>Authorised signatory name
            <input className={inputClass} value={form.authorised_signatory_name ?? ''} onChange={(event) => setField('authorised_signatory_name', event.target.value)} />
          </label>
        </div>
        <div className="mt-5">
          <label htmlFor="business-logo" className={labelClass}>Invoice logo</label>
          {logoUrl && (
            <div className="relative mt-2 h-20 w-40 rounded border border-[#E2E9E4] bg-white p-2">
              <Image src={logoUrl} alt="Business logo preview" fill unoptimized sizes="160px" className="object-contain p-2" />
            </div>
          )}
          <input
            id="business-logo"
            className={`${inputClass} max-w-xl`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void uploadLogo(file)
            }}
            disabled={uploading || saving}
          />
          <p className="mt-1 text-xs text-slate-500">JPEG, PNG or WebP; up to 5 MB. Stored in a private Supabase bucket.</p>
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-[#183628]">Invoice settings</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>Invoice prefix
            <input className={inputClass} value={form.invoice_prefix} onChange={(event) => setField('invoice_prefix', event.target.value)} maxLength={3} />
          </label>
          <label className={labelClass}>Credit note prefix
            <input className={inputClass} value={form.credit_note_prefix} onChange={(event) => setField('credit_note_prefix', event.target.value)} maxLength={3} />
          </label>
        </div>
        <label className="mt-5 flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-[#E2E9E4] p-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-[#2F6B52]"
            checked={form.product_prices_include_gst}
            onChange={(event) => setField('product_prices_include_gst', event.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-[#183628]">Product prices include GST</span>
            <span className="mt-1 block text-xs text-slate-500">Default: off (prices exclude GST) until you change and save this setting.</span>
          </span>
        </label>
        <label className="mt-4 block">
          <span className={labelClass}>Terms for invoices</span>
          <textarea className={`${inputClass} min-h-24`} value={form.terms ?? ''} onChange={(event) => setField('terms', event.target.value)} rows={3} />
        </label>
        <label className="mt-4 block">
          <span className={labelClass}>Invoice notes</span>
          <textarea className={`${inputClass} min-h-24`} value={form.notes ?? ''} onChange={(event) => setField('notes', event.target.value)} rows={3} />
        </label>
      </section>

      <section className="rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-[#183628]">Bank details</h2>
        <p className="mt-1 text-sm text-slate-500">Visible only to owners. These details will be printed on invoices.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {([
            ['account_holder', 'Account holder'],
            ['account_number', 'Account number'],
            ['ifsc', 'IFSC'],
            ['bank_name', 'Bank name'],
            ['branch', 'Branch'],
          ] as const).map(([key, label]) => (
            <label key={key} className={labelClass}>{label}
              <input
                className={inputClass}
                value={form.bank_details[key] ?? ''}
                onChange={(event) => setBank(key, key === 'ifsc' ? event.target.value.toUpperCase() : event.target.value)}
                autoComplete="off"
              />
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E9E4] bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-[#183628]">Shipping tax treatment</h2>
        <p className="mt-1 text-sm text-slate-500">Leave the rate blank until your CA confirms the applicable treatment.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>Shipping GST rate (%)
            <input className={inputClass} type="number" min="0" max="100" step="0.01" value={form.shipping_gst_rate_percent} onChange={(event) => setField('shipping_gst_rate_percent', event.target.value)} placeholder="Not set" />
          </label>
          <label className={labelClass}>Shipping HSN code
            <input className={inputClass} value={form.shipping_hsn_code ?? ''} onChange={(event) => setField('shipping_hsn_code', event.target.value)} maxLength={20} />
          </label>
        </div>
        <label className="mt-4 flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-[#E2E9E4] p-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-[#2F6B52]"
            checked={form.shipping_prices_include_gst}
            onChange={(event) => setField('shipping_prices_include_gst', event.target.checked)}
          />
          <span className="text-sm font-medium text-[#183628]">Shipping charges include GST</span>
        </label>
      </section>

      <section className="rounded-xl border border-dashed border-[#CBD7CE] bg-[#F8FAF8] p-4 sm:p-6">
        <h2 className="text-base font-semibold text-[#183628]">E-invoice (IRN)</h2>
        <p className="mt-1 text-sm text-slate-600">Not enabled. Confirm e-invoicing applicability with your CA before enabling it.</p>
      </section>

      <button
        type="submit"
        disabled={saving || uploading}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1F4D3A] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? <LoaderCircle aria-hidden="true" size={17} className="animate-spin" /> : <Save aria-hidden="true" size={17} />}
        Save settings
      </button>
      {uploading && <span className="ml-3 text-sm text-slate-600"><Upload aria-hidden="true" size={15} className="mr-1 inline" />Uploading logo…</span>}
    </form>
  )
}
