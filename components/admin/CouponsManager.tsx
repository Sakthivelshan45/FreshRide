'use client'

import { useEffect, useState } from 'react'
import { Plus, Save, X } from 'lucide-react'
import { DataTable, EmptyState, Skeleton, StatusBadge } from '@/components/admin/AdminPrimitives'
import { fetchAdminMutation } from '@/lib/admin/admin-toast'
import type { Database } from '@/types/database'

type Coupon = Database['public']['Tables']['coupons']['Row']
type CouponDraft = {
  code: string
  type: 'percent' | 'fixed'
  value: string
  min_order: string
  max_uses: string
  expires_at: string
  is_active: boolean
}

const blankDraft = (): CouponDraft => ({
  code: '',
  type: 'percent',
  value: '',
  min_order: '',
  max_uses: '',
  expires_at: '',
  is_active: true,
})

function draftFromCoupon(coupon: Coupon): CouponDraft {
  return {
    code: coupon.code,
    type: coupon.type,
    value: String(coupon.value),
    min_order: coupon.min_order === null ? '' : String(coupon.min_order),
    max_uses: coupon.max_uses === null ? '' : String(coupon.max_uses),
    expires_at: coupon.expires_at ? new Date(coupon.expires_at).toISOString().slice(0, 16) : '',
    is_active: coupon.is_active,
  }
}

function couponPayload(draft: CouponDraft) {
  return {
    code: draft.code.trim().toUpperCase(),
    type: draft.type,
    value: Number(draft.value),
    min_order: draft.min_order ? Number(draft.min_order) : null,
    max_uses: draft.max_uses ? Number(draft.max_uses) : null,
    expires_at: draft.expires_at ? new Date(draft.expires_at).toISOString() : null,
    is_active: draft.is_active,
  }
}

function CouponEditor({
  initial,
  onCancel,
  onSaved,
}: {
  initial: { id: string; draft: CouponDraft } | { id: null; draft: CouponDraft }
  onCancel: () => void
  onSaved: (coupon: Coupon) => void
}) {
  const [draft, setDraft] = useState(initial.draft)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await fetchAdminMutation('/api/admin/coupons', {
        method: initial.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...couponPayload(draft), ...(initial.id ? { id: initial.id } : {}) }),
      }, {
        title: initial.id ? 'Coupon updated' : 'Coupon created',
        description: initial.id
          ? `${draft.code.trim().toUpperCase()} changes were saved.`
          : `${draft.code.trim().toUpperCase()} is ready to use at checkout.`,
      })
      const result = await response.json() as { coupon?: Coupon; error?: string }
      if (!response.ok || !result.coupon) throw new Error(result.error || 'Could not save this coupon.')
      onSaved(result.coupon)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this coupon.')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-[#DDE5DE] bg-white px-3 text-sm outline-none focus:border-[#2F6B52] focus:ring-2 focus:ring-[#2F6B52]/15'
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-[#E2E9E4] bg-white p-4 sm:p-5">
      <h2 className="text-lg font-semibold text-[#183628]">{initial.id ? 'Edit coupon' : 'Create coupon'}</h2>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm font-medium text-[#183628]">Code
          <input className={inputClass} value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} maxLength={40} required />
        </label>
        <label className="text-sm font-medium text-[#183628]">Discount type
          <select className={inputClass} value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as CouponDraft['type'] })}>
            <option value="percent">Percent</option>
            <option value="fixed">Flat amount (INR)</option>
          </select>
        </label>
        <label className="text-sm font-medium text-[#183628]">{draft.type === 'percent' ? 'Percent off' : 'Amount off (INR)'}
          <input className={inputClass} type="number" min="0.01" max={draft.type === 'percent' ? 100 : undefined} step="0.01" value={draft.value} onChange={(event) => setDraft({ ...draft, value: event.target.value })} required />
        </label>
        <label className="text-sm font-medium text-[#183628]">Minimum order (INR)
          <input className={inputClass} type="number" min="0" step="0.01" value={draft.min_order} onChange={(event) => setDraft({ ...draft, min_order: event.target.value })} />
        </label>
        <label className="text-sm font-medium text-[#183628]">Usage limit
          <input className={inputClass} type="number" min="1" step="1" value={draft.max_uses} onChange={(event) => setDraft({ ...draft, max_uses: event.target.value })} />
        </label>
        <label className="text-sm font-medium text-[#183628]">Expiry
          <input className={inputClass} type="datetime-local" value={draft.expires_at} onChange={(event) => setDraft({ ...draft, expires_at: event.target.value })} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[#183628]">
          <input type="checkbox" checked={draft.is_active} onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })} className="h-4 w-4 accent-[#2F6B52]" />
          Active
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-semibold text-white hover:bg-[#173c2c] disabled:opacity-60">
          <Save aria-hidden="true" size={16} /> {saving ? 'Saving…' : 'Save coupon'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#CBD7CE] px-4 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">
          <X aria-hidden="true" size={16} /> Cancel
        </button>
      </div>
    </form>
  )
}

export default function CouponsManager() {
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editor, setEditor] = useState<{ id: string; draft: CouponDraft } | { id: null; draft: CouponDraft } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/admin/coupons', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { coupons?: Coupon[]; error?: string }
        if (!response.ok || !result.coupons) throw new Error(result.error || 'Could not load coupons.')
        setCoupons(result.coupons)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Could not load coupons.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {editor ? (
        <CouponEditor
          key={editor.id ?? 'new'}
          initial={editor}
          onCancel={() => setEditor(null)}
          onSaved={(coupon) => {
            setCoupons((current) => [coupon, ...current.filter((item) => item.id !== coupon.id)])
            setEditor(null)
          }}
        />
      ) : (
        <button type="button" onClick={() => setEditor({ id: null, draft: blankDraft() })} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-semibold text-white hover:bg-[#173c2c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52]">
          <Plus aria-hidden="true" size={17} /> Create coupon
        </button>
      )}
      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E9E4] bg-white p-4" aria-label="Loading coupons">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
        </div>
      ) : coupons.length === 0 ? (
        <EmptyState title="No coupons yet" description="Create your first discount code for the store." />
      ) : (
        <DataTable caption="Store coupons" headers={['Code', 'Discount', 'Minimum order', 'Usage', 'Expiry', 'Status', '']}>
          {coupons.map((coupon) => (
            <tr key={coupon.id}>
              <td className="px-4 py-3 font-semibold text-[#183628]">{coupon.code}</td>
              <td className="px-4 py-3">{coupon.type === 'percent' ? `${coupon.value}%` : `₹${Number(coupon.value).toFixed(2)}`}</td>
              <td className="px-4 py-3">{coupon.min_order === null ? '—' : `₹${Number(coupon.min_order).toFixed(2)}`}</td>
              <td className="px-4 py-3">{coupon.used_count}{coupon.max_uses === null ? ' / unlimited' : ` / ${coupon.max_uses}`}</td>
              <td className="px-4 py-3">{coupon.expires_at ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(coupon.expires_at)) : 'No expiry'}</td>
              <td className="px-4 py-3"><StatusBadge status={coupon.is_active ? 'active' : 'cancelled'} label={coupon.is_active ? 'Active' : 'Inactive'} /></td>
              <td className="px-4 py-3 text-right">
                <button type="button" onClick={() => setEditor({ id: coupon.id, draft: draftFromCoupon(coupon) })} className="min-h-9 rounded-md border border-[#CBD7CE] px-3 text-sm font-medium text-[#1F4D3A] hover:bg-[#F3F7F4]">Edit</button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  )
}
