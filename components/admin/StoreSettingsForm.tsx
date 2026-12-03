'use client'

import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { toPaise } from '@/lib/gst/money'
import { Skeleton } from '@/components/admin/AdminPrimitives'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'

type Settings = {
  store_name: string
  notification_email: string
  whatsapp_number: string
  standard_fee_paise: number
  free_shipping_threshold_paise: number
}

const inputClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15'
const rupeesText = (paise: number) => (paise / 100).toFixed(2)

export default function StoreSettingsForm() {
  const [settings, setSettings] = useState<Settings>({
    store_name: '',
    notification_email: '',
    whatsapp_number: '',
    standard_fee_paise: 9900,
    free_shipping_threshold_paise: 99900,
  })
  const [fee, setFee] = useState('99.00')
  const [threshold, setThreshold] = useState('999.00')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/admin/settings/store', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { settings?: Settings; error?: string }
        if (!response.ok || !result.settings) throw new Error(result.error || 'Could not load store settings.')
        setSettings(result.settings)
        setFee(rupeesText(result.settings.standard_fee_paise))
        setThreshold(rupeesText(result.settings.free_shipping_threshold_paise))
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Could not load store settings.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const standardFeePaise = toPaise(fee)
      const freeThresholdPaise = toPaise(threshold)
      const response = await fetchAdminMutation('/api/admin/settings/store', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_name: settings.store_name,
          notification_email: settings.notification_email || null,
          whatsapp_number: settings.whatsapp_number || null,
          standard_fee_paise: standardFeePaise,
          free_shipping_threshold_paise: freeThresholdPaise,
        }),
      }, {
        title: 'Store settings saved',
        description: 'Store contact and shipping charge settings were updated.',
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not save store settings.')
      setSettings((current) => ({ ...current, standard_fee_paise: standardFeePaise, free_shipping_threshold_paise: freeThresholdPaise }))
      setSuccess('Store settings saved.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save store settings.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-5" aria-label="Loading store settings"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>

  return (
    <form onSubmit={submit} className="space-y-5 rounded-xl border border-[#E2E9E4] bg-white p-4 sm:p-6">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{success}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-[#183628] sm:col-span-2">Store name
          <input className={inputClass} value={settings.store_name} onChange={(event) => setSettings({ ...settings, store_name: event.target.value })} maxLength={120} required />
        </label>
        <label className="text-sm font-medium text-[#183628]">Customer contact email
          <input className={inputClass} type="email" value={settings.notification_email} onChange={(event) => setSettings({ ...settings, notification_email: event.target.value })} maxLength={254} />
          <span className="mt-1 block text-xs font-normal text-slate-500">Shown in the site footer and Contact Us page.</span>
        </label>
        <label className="text-sm font-medium text-[#183628]">WhatsApp number
          <input className={inputClass} type="tel" value={settings.whatsapp_number} onChange={(event) => setSettings({ ...settings, whatsapp_number: event.target.value })} maxLength={30} placeholder="+91…" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Used for the WhatsApp links in the site header and footer. A 10-digit Indian number is accepted.</span>
        </label>
        <label className="text-sm font-medium text-[#183628]">Standard shipping fee (INR)
          <input className={inputClass} type="number" min="0" step="0.01" value={fee} onChange={(event) => setFee(event.target.value)} required />
        </label>
        <label className="text-sm font-medium text-[#183628]">Free shipping from (INR)
          <input className={inputClass} type="number" min="0" step="0.01" value={threshold} onChange={(event) => setThreshold(event.target.value)} required />
        </label>
      </div>
      <p className="text-xs leading-5 text-slate-500">Charges are saved as integer paise. Free shipping applies when the discounted subtotal reaches the configured threshold.</p>
      <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-semibold text-white hover:bg-[#173c2c] disabled:opacity-60">
        <Save aria-hidden="true" size={16} /> {saving ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  )
}
