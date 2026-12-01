'use client'

import { useCallback, useMemo, useState } from 'react'
import { Building2, Mail, MessageSquare, Phone, Save } from 'lucide-react'
import type { Database } from '@/types/database'
import { createClient } from '@/lib/supabase/client'
import { useAdminRealtimeToast } from '@/components/admin/useAdminRealtimeToast'
import { useRealtimeTable, type AdminRealtimeChange, type AdminRealtimeListener } from '@/lib/hooks/useRealtimeTable'
import { useInitialRows } from '@/lib/hooks/useInitialRows'

type BusinessEnquiry = Database['public']['Tables']['business_enquiries']['Row']

const statusColors: Record<string, string> = {
  new: 'bg-blue-100 text-blue-700',
  contacted: 'bg-amber-100 text-amber-700',
  quoted: 'bg-purple-100 text-purple-700',
  won: 'bg-green-100 text-green-700',
  lost: 'bg-gray-100 text-gray-600',
}

function EnquiryControls({
  enquiry,
  onSaved,
}: {
  enquiry: BusinessEnquiry
  onSaved: (updated: BusinessEnquiry) => void
}) {
  const [status, setStatus] = useState(enquiry.status)
  const [notes, setNotes] = useState(enquiry.admin_notes ?? '')
  const [followUp, setFollowUp] = useState(enquiry.follow_up_at ?? '')
  const [gstin, setGstin] = useState(enquiry.buyer_gstin ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setSaving(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/enquiries/${enquiry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          admin_notes: notes.trim() || null,
          follow_up_at: followUp || null,
          buyer_gstin: gstin.trim().toUpperCase() || null,
        }),
      })
      const result = await response.json() as { enquiry?: BusinessEnquiry; error?: string }
      if (!response.ok || !result.enquiry) throw new Error(result.error || 'Could not update this enquiry.')
      onSaved(result.enquiry)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update this enquiry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-4 border-t border-silver pt-4">
      {error && <p role="alert" className="mb-3 text-xs text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-navy-dark">Status
          <select value={status} onChange={(event) => setStatus(event.target.value as BusinessEnquiry['status'])} className="mt-1 block min-h-10 w-full rounded-md border border-silver bg-white px-2 text-sm">
            {['new', 'contacted', 'quoted', 'won', 'lost', ...(status === 'converted' || status === 'closed' ? [status] : [])].map((option) => (
              <option key={option} value={option}>{option.replace(/^\w/, (letter) => letter.toUpperCase())}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-navy-dark">Follow-up date
          <input type="date" value={followUp} onChange={(event) => setFollowUp(event.target.value)} className="mt-1 block min-h-10 w-full rounded-md border border-silver bg-white px-2 text-sm" />
        </label>
        <label className="text-xs font-medium text-navy-dark">Buyer GSTIN (optional)
          <input value={gstin} onChange={(event) => setGstin(event.target.value.toUpperCase())} maxLength={15} className="mt-1 block min-h-10 w-full rounded-md border border-silver bg-white px-2 text-sm uppercase" />
        </label>
        <div className="flex items-end">
          <button type="button" onClick={() => void save()} disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-md bg-green-primary px-3 text-sm font-medium text-white hover:bg-green-primary/90 disabled:opacity-60">
            <Save aria-hidden="true" size={14} /> {saving ? 'Saving…' : 'Save updates'}
          </button>
        </div>
      </div>
      <label className="mt-3 block text-xs font-medium text-navy-dark">Admin notes
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={5000} rows={2} className="mt-1 block w-full resize-y rounded-md border border-silver bg-white p-2 text-sm" />
      </label>
    </div>
  )
}

async function fetchEnquiryById(id: string): Promise<BusinessEnquiry | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('business_enquiries')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  return data
}

export default function EnquiriesLiveView({
  initialEnquiries,
}: {
  initialEnquiries: BusinessEnquiry[]
}) {
  const [enquiries, setEnquiries] = useInitialRows(initialEnquiries)
  const { showToast, toast } = useAdminRealtimeToast()

  const refetchEnquiries = useCallback(async () => {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('business_enquiries')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error
    setEnquiries(data ?? [])
  }, [setEnquiries])

  const handleRealtimeChange = useCallback(async (change: AdminRealtimeChange) => {
    if (change.event === 'DELETE') {
      const id = change.oldRecord?.id
      if (typeof id === 'string') {
        setEnquiries((current) => current.filter((enquiry) => enquiry.id !== id))
      } else {
        console.error('Realtime enquiry DELETE did not include the old row ID:', change)
      }
      return
    }

    const id = change.record?.id
    if (typeof id !== 'string') {
      console.error('Realtime enquiry event did not include an enquiry ID:', change)
      return
    }

    const enquiry = await fetchEnquiryById(id)
    if (!enquiry) {
      setEnquiries((current) => current.filter((existing) => existing.id !== id))
      return
    }

    if (change.event === 'INSERT') showToast('New enquiry received')
    setEnquiries((current) => {
      const existingIndex = current.findIndex((existing) => existing.id === enquiry.id)
      if (change.event === 'UPDATE' && existingIndex >= 0) {
        const next = [...current]
        next[existingIndex] = enquiry
        return next
      }
      return [enquiry, ...current.filter((existing) => existing.id !== enquiry.id)]
    })
  }, [setEnquiries, showToast])

  const listeners = useMemo<AdminRealtimeListener[]>(() => [
    {
      id: 'enquiry-row-changes',
      source: 'postgres_changes',
      table: 'business_enquiries',
      events: ['INSERT', 'UPDATE'],
      onChange: handleRealtimeChange,
    },
    {
      id: 'enquiry-deletes',
      source: 'broadcast',
      table: 'business_enquiries',
      events: ['DELETE'],
      onChange: handleRealtimeChange,
    },
  ], [handleRealtimeChange])

  useRealtimeTable({
    channelName: 'admin:enquiries',
    listeners,
    onConnectionError: refetchEnquiries,
  })

  return (
    <>
      {toast}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-serif text-2xl text-navy-dark">Business Enquiries</h1>
          <p className="text-sm text-green-secondary mt-1">{enquiries.length} total enquiries</p>
        </div>
        <div className="flex gap-3">
          {['new', 'contacted', 'quoted', 'won', 'lost'].map((status) => (
            <div key={status} className="text-center">
              <p className="text-lg font-bold text-navy-dark">
                {enquiries.filter((enquiry) => enquiry.status === status).length}
              </p>
              <p className="text-[10px] text-green-secondary capitalize">{status}</p>
            </div>
          ))}
        </div>
      </div>

      {enquiries.length === 0 ? (
        <div className="bg-white border border-silver p-10 text-center">
          <MessageSquare size={40} className="text-silver mx-auto mb-3" />
          <p className="text-green-secondary text-sm">No enquiries yet, or database not configured.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {enquiries.map((enquiry) => (
            <div key={enquiry.id} className="bg-white border border-silver p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Building2 size={14} className="text-green-primary" />
                    <h3 className="font-medium text-navy-dark">{enquiry.company_name}</h3>
                  </div>
                  <p className="text-xs text-green-secondary">
                    {enquiry.business_type} · {enquiry.location}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-1 ${statusColors[enquiry.status] || 'bg-gray-100 text-gray-600'}`}>
                    {enquiry.status}
                  </span>
                  <span className="text-xs text-green-light">
                    {new Date(enquiry.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs mb-3">
                <div className="flex items-center gap-1.5 text-green-secondary">
                  <Mail size={12} /> {enquiry.email}
                </div>
                <div className="flex items-center gap-1.5 text-green-secondary">
                  <Phone size={12} /> {enquiry.phone}
                </div>
                <div className="text-green-secondary">
                  Qty: <span className="font-medium text-navy-dark">{enquiry.quantity}</span>
                </div>
              </div>
              {enquiry.requirements && (
                <p className="text-xs text-green-secondary bg-light-bg p-3">{enquiry.requirements}</p>
              )}
              {enquiry.admin_notes && <p className="mt-3 text-xs text-slate-700"><span className="font-semibold">Admin notes:</span> {enquiry.admin_notes}</p>}
              {enquiry.follow_up_at && <p className="mt-2 text-xs text-slate-600">Follow-up: {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(`${enquiry.follow_up_at}T00:00:00`))}</p>}
              <EnquiryControls
                key={`${enquiry.id}-${enquiry.status}-${enquiry.follow_up_at ?? ''}`}
                enquiry={enquiry}
                onSaved={(updated) => setEnquiries((current) => current.map((item) => item.id === updated.id ? updated : item))}
              />
            </div>
          ))}
        </div>
      )}
    </>
  )
}
