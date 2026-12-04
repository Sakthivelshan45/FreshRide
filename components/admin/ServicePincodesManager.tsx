'use client'

import { useRef, useState } from 'react'
import { Loader2, MapPin, Pencil, Plus, Save, X } from 'lucide-react'

type ServicePincode = {
  pincode: string
  min_days: number
  max_days: number
  active: boolean
}

type EditablePincode = {
  pincode: string
  min_days: string
  max_days: string
  active: boolean
}

type ApiResult = {
  error?: string
  details?: string[]
  success?: boolean
  imported?: number
}

function isServicePincodeList(value: unknown): value is ServicePincode[] {
  return Array.isArray(value) && value.every((item) =>
    typeof item === 'object' &&
    item !== null &&
    typeof item.pincode === 'string' &&
    typeof item.min_days === 'number' &&
    typeof item.max_days === 'number' &&
    typeof item.active === 'boolean'
  )
}

function toEditable(pincode: ServicePincode): EditablePincode {
  return {
    pincode: pincode.pincode.trim(),
    min_days: String(pincode.min_days),
    max_days: String(pincode.max_days),
    active: pincode.active,
  }
}

async function readApiResult(response: Response): Promise<ApiResult> {
  try {
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null) return {}
    const result = body as Record<string, unknown>
    return {
      error: typeof result.error === 'string' ? result.error : undefined,
      details: Array.isArray(result.details)
        ? result.details.filter((detail): detail is string => typeof detail === 'string')
        : undefined,
      success: result.success === true,
      imported: typeof result.imported === 'number' ? result.imported : undefined,
    }
  } catch {
    return {}
  }
}

export default function ServicePincodesManager({
  initialPincodes,
}: {
  initialPincodes: ServicePincode[]
}) {
  const [pincodes, setPincodes] = useState(initialPincodes.map((item) => ({
    ...item,
    pincode: item.pincode.trim(),
  })))
  const [newPincode, setNewPincode] = useState<EditablePincode>({
    pincode: '',
    min_days: '',
    max_days: '',
    active: true,
  })
  const [editingPincode, setEditingPincode] = useState<string | null>(null)
  const [draft, setDraft] = useState<EditablePincode | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const save = async (record: EditablePincode, method: 'POST' | 'PATCH') => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/admin/service-pincodes', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pincode: record.pincode.trim(),
          min_days: Number(record.min_days),
          max_days: Number(record.max_days),
          active: record.active,
        }),
      })
      const result = await readApiResult(response)
      if (!response.ok || !result.success) {
        setError(result.error ?? `Could not save pincode (HTTP ${response.status}).`)
        return false
      }

      const saved: ServicePincode = {
        pincode: record.pincode.trim(),
        min_days: Number(record.min_days),
        max_days: Number(record.max_days),
        active: record.active,
      }
      setPincodes((current) => {
        const existingIndex = current.findIndex((item) => item.pincode === saved.pincode)
        if (existingIndex < 0) return [...current, saved].sort((a, b) => a.pincode.localeCompare(b.pincode))
        return current.map((item) => item.pincode === saved.pincode ? saved : item)
      })
      setSuccess(method === 'POST' ? 'Pincode added.' : 'Pincode updated.')
      return true
    } catch (requestError) {
      console.error('Serviceable pincode save request failed:', requestError)
      setError('Could not reach the server. Please try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const submitNewPincode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (await save(newPincode, 'POST')) {
      setNewPincode({ pincode: '', min_days: '', max_days: '', active: true })
    }
  }

  const saveEdit = async () => {
    if (!draft) return
    if (await save(draft, 'PATCH')) {
      setEditingPincode(null)
      setDraft(null)
    }
  }

  const toggleActive = async (record: ServicePincode) => {
    await save({ ...toEditable(record), active: !record.active }, 'PATCH')
  }

  const importCsv = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/admin/service-pincodes/import', {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: await file.text(),
      })
      const result = await readApiResult(response)
      if (!response.ok || !result.success) {
        setError([
          result.error ?? `Could not import CSV (HTTP ${response.status}).`,
          ...(result.details ?? []),
        ].join(' '))
        return
      }

      const refresh = await fetch('/api/admin/service-pincodes', { cache: 'no-store' })
      const refreshed = await readApiResult(refresh)
      if (!refresh.ok) {
        setError(refreshed.error ?? 'CSV import succeeded, but the updated list could not be loaded.')
        return
      }
      const body: unknown = await refresh.json()
      if (typeof body !== 'object' || body === null || !isServicePincodeList((body as Record<string, unknown>).pincodes)) {
        setError('CSV import succeeded, but the server returned an invalid pincode list.')
        return
      }
      const importedPincodes = (body as { pincodes: ServicePincode[] }).pincodes
      setPincodes(importedPincodes.map((item) => ({
        ...item,
        pincode: item.pincode.trim(),
      })))
      setSuccess(`${result.imported ?? 0} pincode records imported or updated.`)
    } catch (requestError) {
      console.error('Serviceable pincode CSV import failed:', requestError)
      setError('Could not import the CSV file. Please try again.')
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const beginEdit = (record: ServicePincode) => {
    setError('')
    setSuccess('')
    setEditingPincode(record.pincode)
    setDraft(toEditable(record))
  }

  const inputClass = 'w-full rounded-md border border-silver bg-white px-3 py-2.5 text-sm text-navy-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary'

  return (
    <div className="space-y-6">
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">{success}</div>}

      <form onSubmit={submitNewPincode} className="rounded-xl border border-silver bg-white p-4 shadow-sm sm:p-6">
        <h2 className="font-medium text-navy-dark">Add a serviceable pincode</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-end">
          <label className="block text-xs font-semibold uppercase tracking-wide text-navy-dark">
            Six-digit pincode
            <input
              value={newPincode.pincode}
              onChange={(event) => setNewPincode((current) => ({ ...current, pincode: event.target.value.replace(/\D/g, '').slice(0, 6) }))}
              className={`${inputClass} mt-1.5 font-mono`}
              inputMode="numeric"
              autoComplete="postal-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          <label className="block text-xs font-semibold uppercase tracking-wide text-navy-dark">
            Minimum days
            <input
              type="number"
              min={1}
              max={60}
              value={newPincode.min_days}
              onChange={(event) => setNewPincode((current) => ({ ...current, min_days: event.target.value }))}
              className={`${inputClass} mt-1.5`}
              required
            />
          </label>
          <label className="block text-xs font-semibold uppercase tracking-wide text-navy-dark">
            Maximum days
            <input
              type="number"
              min={1}
              max={60}
              value={newPincode.max_days}
              onChange={(event) => setNewPincode((current) => ({ ...current, max_days: event.target.value }))}
              className={`${inputClass} mt-1.5`}
              required
            />
          </label>
          <button type="submit" disabled={busy} className="btn-primary min-h-11 justify-center disabled:opacity-60">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            Add pincode
          </button>
        </div>
        <p className="mt-3 text-xs text-green-secondary">Delivery-day values must be whole numbers from 1 to 60.</p>
      </form>

      <section className="rounded-xl border border-silver bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-medium text-navy-dark">Bulk import CSV</h2>
            <p className="mt-1 text-xs text-green-secondary">
              Headers: <code>pincode,min_days,max_days</code> and optional <code>active</code>. Use true or false for active; existing pincodes are updated.
            </p>
          </div>
          <div>
            <label htmlFor="pincode-csv" className="sr-only">Choose pincode CSV file</label>
            <input
              ref={fileInput}
              id="pincode-csv"
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(event) => void importCsv(event.target.files?.[0])}
              className="block w-full max-w-sm text-sm file:mr-3 file:min-h-10 file:rounded-md file:border-0 file:bg-green-primary file:px-4 file:font-semibold file:text-white hover:file:bg-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
            />
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-silver bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-silver px-4 py-4 sm:px-6">
          <h2 className="font-medium text-navy-dark">Pincode records</h2>
          <span className="text-sm tabular-nums text-green-secondary">{pincodes.length} total</span>
        </div>
        {pincodes.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <MapPin size={28} className="mx-auto mb-3 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-medium text-navy-dark">No serviceable pincodes added</p>
            <p className="mt-1 text-xs text-slate-500">The pincode checker will remain hidden until records are added.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-light-bg text-left text-xs uppercase tracking-wide text-green-secondary">
                <tr>
                  <th scope="col" className="px-4 py-3 text-right">#</th>
                  <th scope="col" className="px-4 py-3">Pincode</th>
                  <th scope="col" className="px-4 py-3">Min days</th>
                  <th scope="col" className="px-4 py-3">Max days</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEF0]">
                {pincodes.map((record, index) => {
                  const isEditing = editingPincode === record.pincode && draft !== null
                  const current = isEditing ? draft : toEditable(record)
                  return (
                    <tr key={record.pincode} className="hover:bg-light-bg">
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{index + 1}</td>
                      <td className="px-4 py-3 font-mono font-medium text-navy-dark">
                        {record.pincode}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <input
                            aria-label={`Minimum delivery days for ${record.pincode}`}
                            type="number"
                            min={1}
                            max={60}
                            value={current.min_days}
                            onChange={(event) => setDraft((value) => value ? { ...value, min_days: event.target.value } : value)}
                            className={`${inputClass} max-w-24`}
                          />
                        ) : record.min_days}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <input
                            aria-label={`Maximum delivery days for ${record.pincode}`}
                            type="number"
                            min={1}
                            max={60}
                            value={current.max_days}
                            onChange={(event) => setDraft((value) => value ? { ...value, max_days: event.target.value } : value)}
                            className={`${inputClass} max-w-24`}
                          />
                        ) : record.max_days}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-navy-dark">
                            <input
                              type="checkbox"
                              checked={current.active}
                              onChange={(event) => setDraft((value) => value ? { ...value, active: event.target.checked } : value)}
                              className="h-4 w-4 accent-green-primary"
                            />
                            Active
                          </label>
                        ) : (
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${record.active ? 'bg-green-50 text-green-800' : 'bg-slate-100 text-slate-600'}`}>
                            {record.active ? 'Active' : 'Inactive'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void saveEdit()}
                              disabled={busy}
                              className="inline-flex min-h-10 items-center gap-1 rounded px-2 text-xs font-semibold text-green-primary hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:opacity-50"
                            >
                              <Save size={14} /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingPincode(null); setDraft(null) }}
                              disabled={busy}
                              className="inline-flex min-h-10 items-center gap-1 rounded px-2 text-xs text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
                            >
                              <X size={14} /> Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => beginEdit(record)}
                              disabled={busy || editingPincode !== null}
                              className="inline-flex min-h-10 items-center gap-1 rounded px-2 text-xs font-semibold text-green-primary hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:opacity-50"
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleActive(record)}
                              disabled={busy || editingPincode !== null}
                              className="inline-flex min-h-10 items-center rounded px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50"
                            >
                              {record.active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
