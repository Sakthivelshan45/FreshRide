'use client'

import { useState, type FormEvent } from 'react'
import { Check, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react'
import { INDIAN_STATES } from '@/lib/utils/helpers'
import { createClient } from '@/lib/supabase/client'
import type { Address } from '@/types/database'

type AddressFormValues = {
  name: string
  phone: string
  line1: string
  line2: string
  city: string
  state: string
  pincode: string
}

const EMPTY_FORM: AddressFormValues = {
  name: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  pincode: '',
}

function sortAddresses(addresses: Address[]) {
  return [...addresses].sort((left, right) =>
    Number(right.is_default) - Number(left.is_default) ||
    right.created_at.localeCompare(left.created_at)
  )
}

function validateAddress(form: AddressFormValues) {
  if (form.name.trim().length < 2) return 'Enter the recipient’s name.'
  const phoneDigits = form.phone.replace(/\D/g, '')
  const localPhone = phoneDigits.length === 12 && phoneDigits.startsWith('91') ? phoneDigits.slice(2) : phoneDigits
  if (!/^[6-9]\d{9}$/.test(localPhone)) return 'Enter a valid 10-digit mobile number.'
  if (form.line1.trim().length < 5) return 'Enter a complete address in Address line 1.'
  if (form.city.trim().length < 2) return 'Enter a valid city.'
  if (!INDIAN_STATES.includes(form.state)) return 'Select a state or union territory.'
  if (!/^[1-9]\d{5}$/.test(form.pincode.trim())) return 'Enter a valid 6-digit PIN code.'
  return null
}

export default function AddressManager({
  userId,
  initialAddresses,
}: {
  userId: string
  initialAddresses: Address[]
}) {
  const [addresses, setAddresses] = useState(() => sortAddresses(initialAddresses))
  const [form, setForm] = useState<AddressFormValues>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyAddressId, setBusyAddressId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function startNewAddress() {
    setForm(EMPTY_FORM)
    setEditingId(null)
    setError('')
    setNotice('')
    setFormOpen(true)
  }

  function startEdit(address: Address) {
    setForm({
      name: address.name,
      phone: address.phone ?? '',
      line1: address.line1,
      line2: address.line2 ?? '',
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    })
    setEditingId(address.id)
    setError('')
    setNotice('')
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingId(null)
    setError('')
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')

    const validationError = validateAddress(form)
    if (validationError) {
      setError(validationError)
      return
    }

    setSaving(true)
    try {
      const supabase = createClient()
      const values = {
        name: form.name.trim(),
        phone: form.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''),
        line1: form.line1.trim(),
        line2: form.line2.trim() || null,
        city: form.city.trim(),
        state: form.state,
        pincode: form.pincode.trim(),
      }

      if (editingId) {
        const { data, error: updateError } = await supabase
          .from('addresses')
          .update(values)
          .eq('id', editingId)
          .eq('user_id', userId)
          .select('id, user_id, name, phone, line1, line2, city, state, pincode, is_default, created_at')
          .single()
        if (updateError) throw updateError
        setAddresses((current) => sortAddresses(current.map((address) => address.id === data.id ? data : address)))
        setNotice('Address updated.')
      } else {
        const { data, error: insertError } = await supabase
          .from('addresses')
          .insert({
            ...values,
            user_id: userId,
            is_default: addresses.length === 0,
          })
          .select('id, user_id, name, phone, line1, line2, city, state, pincode, is_default, created_at')
          .single()
        if (insertError) throw insertError
        setAddresses((current) => sortAddresses([...current, data]))
        setNotice('Address saved.')
      }

      setFormOpen(false)
      setEditingId(null)
    } catch (saveError) {
      console.error('Saved address update failed:', saveError)
      setError(saveError instanceof Error ? saveError.message : 'Could not save this address. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function setDefaultAddress(addressId: string) {
    setBusyAddressId(addressId)
    setError('')
    setNotice('')

    try {
      const supabase = createClient()
      const previousDefault = addresses.find((address) => address.is_default)
      const { error: clearError } = await supabase
        .from('addresses')
        .update({ is_default: false })
        .eq('user_id', userId)
      if (clearError) throw clearError

      const { data, error: defaultError } = await supabase
        .from('addresses')
        .update({ is_default: true })
        .eq('id', addressId)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle()
      if (defaultError || !data) {
        let restoreFailed = false
        if (previousDefault) {
          const { error: restoreError } = await supabase
            .from('addresses')
            .update({ is_default: true })
            .eq('id', previousDefault.id)
            .eq('user_id', userId)
          if (restoreError) {
            console.error('Previous default address restore failed:', restoreError)
            restoreFailed = true
          }
        }
        if (defaultError) throw new Error(
          restoreFailed
            ? 'Could not set the new default, and the previous default could not be restored. Please refresh and try again.'
            : `Could not set the new default address. ${defaultError.message}`
        )
        throw new Error(
          restoreFailed
            ? 'That address could not be found, and the previous default could not be restored. Please refresh the page.'
            : 'That address could not be found. Refresh the page and try again.'
        )
      }

      setAddresses((current) => sortAddresses(current.map((address) => ({
        ...address,
        is_default: address.id === addressId,
      }))))
      setNotice('Default address updated.')
    } catch (defaultError) {
      console.error('Default address update failed:', defaultError)
      setError(defaultError instanceof Error ? defaultError.message : 'Could not update the default address.')
    } finally {
      setBusyAddressId(null)
    }
  }

  async function deleteAddress(address: Address) {
    setBusyAddressId(address.id)
    setError('')
    setNotice('')

    try {
      const supabase = createClient()
      const { data: deletedAddress, error: deleteError } = await supabase
        .from('addresses')
        .delete()
        .eq('id', address.id)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle()
      if (deleteError) throw deleteError
      if (!deletedAddress) throw new Error('This address could not be deleted. Refresh the page and try again.')

      const remainingAddresses = addresses.filter((item) => item.id !== address.id)
      if (address.is_default && remainingAddresses.length > 0) {
        const nextDefault = remainingAddresses[0]
        const { error: defaultError } = await supabase
          .from('addresses')
          .update({ is_default: true })
          .eq('id', nextDefault.id)
          .eq('user_id', userId)
        if (defaultError) {
          setAddresses(remainingAddresses)
          setDeleteId(null)
          throw new Error('Address deleted, but the next default could not be set. Choose a default address.')
        }
      }

      setAddresses(sortAddresses(remainingAddresses.map((item) => ({
        ...item,
        is_default: address.is_default && remainingAddresses.length > 0
          ? item.id === remainingAddresses[0].id
          : item.is_default,
      }))))
      setDeleteId(null)
      setNotice('Address deleted.')
    } catch (deleteError) {
      console.error('Saved address deletion failed:', deleteError)
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this address.')
    } finally {
      setBusyAddressId(null)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-silver pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-green-secondary">Delivery details</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-dark sm:text-4xl">Saved Addresses</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-green-secondary">
            Save delivery addresses for quicker checkout. Your addresses are private to your account.
          </p>
        </div>
        {!formOpen && (
          <button
            type="button"
            onClick={startNewAddress}
            className="btn-primary min-h-11 w-full justify-center sm:w-auto"
          >
            <Plus size={16} aria-hidden="true" />
            Add Address
          </button>
        )}
      </header>

      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}

      {formOpen && (
        <form onSubmit={(event) => void saveAddress(event)} className="space-y-5 border border-silver bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b border-silver pb-4">
            <div>
              <h2 className="font-serif text-xl text-navy-dark">{editingId ? 'Edit address' : 'Add a new address'}</h2>
              <p className="mt-1 text-xs text-green-secondary">Fields marked * are required.</p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              aria-label="Close address form"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-light-bg hover:text-navy-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary disabled:opacity-50"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark sm:col-span-2">
              Recipient name *
              <input
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="mt-1.5 min-h-11 w-full rounded border border-silver px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark sm:col-span-2">
              Mobile number *
              <input
                autoComplete="tel"
                type="tel"
                inputMode="numeric"
                required
                maxLength={14}
                value={form.phone}
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                placeholder="10-digit mobile number"
                className="mt-1.5 min-h-11 w-full rounded border border-silver px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark sm:col-span-2">
              Address line 1 *
              <input
                autoComplete="address-line1"
                required
                minLength={5}
                maxLength={200}
                value={form.line1}
                onChange={(event) => setForm((current) => ({ ...current, line1: event.target.value }))}
                placeholder="House/flat number, street, area"
                className="mt-1.5 min-h-11 w-full rounded border border-silver px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark sm:col-span-2">
              Address line 2
              <input
                autoComplete="address-line2"
                maxLength={200}
                value={form.line2}
                onChange={(event) => setForm((current) => ({ ...current, line2: event.target.value }))}
                placeholder="Apartment, landmark (optional)"
                className="mt-1.5 min-h-11 w-full rounded border border-silver px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark">
              City *
              <input
                autoComplete="address-level2"
                required
                minLength={2}
                maxLength={100}
                value={form.city}
                onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))}
                className="mt-1.5 min-h-11 w-full rounded border border-silver px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark">
              PIN code *
              <input
                autoComplete="postal-code"
                inputMode="numeric"
                required
                minLength={6}
                maxLength={6}
                value={form.pincode}
                onChange={(event) => setForm((current) => ({ ...current, pincode: event.target.value.replace(/\D/g, '').slice(0, 6) }))}
                className="mt-1.5 min-h-11 w-full rounded border border-silver px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-navy-dark sm:col-span-2">
              State / union territory *
              <select
                autoComplete="address-level1"
                required
                value={form.state}
                onChange={(event) => setForm((current) => ({ ...current, state: event.target.value }))}
                className="mt-1.5 min-h-11 w-full rounded border border-silver bg-white px-3 text-sm font-normal normal-case tracking-normal focus:border-green-primary focus:outline-none focus:ring-2 focus:ring-green-primary/15"
              >
                <option value="">Select a state or union territory</option>
                {INDIAN_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
              </select>
            </label>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-silver pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={closeForm} disabled={saving} className="btn-outline min-h-11 w-full justify-center sm:w-auto">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary min-h-11 w-full justify-center disabled:opacity-60 sm:w-auto">
              <Check size={16} aria-hidden="true" />
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {addresses.length === 0 && !formOpen ? (
        <section className="border border-dashed border-silver bg-white px-5 py-12 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-50 text-green-primary">
            <MapPin size={22} aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-medium text-navy-dark">No saved addresses yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-green-secondary">
            Add a delivery address and it will be ready the next time you need it.
          </p>
          <button type="button" onClick={startNewAddress} className="btn-primary mt-5 min-h-11 justify-center">
            <Plus size={16} aria-hidden="true" />
            Add Your First Address
          </button>
        </section>
      ) : (
        <section aria-label="Your saved delivery addresses" className="grid gap-4 md:grid-cols-2">
          {addresses.map((address) => (
            <article key={address.id} className="flex min-w-0 flex-col border border-silver bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-primary">
                    <MapPin size={17} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="break-words font-semibold text-navy-dark">{address.name}</h2>
                    {address.phone && <p className="mt-0.5 text-sm text-green-secondary">{address.phone}</p>}
                  </div>
                </div>
                {address.is_default && (
                  <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-green-800">
                    Default
                  </span>
                )}
              </div>

              <address className="mt-4 flex-1 space-y-1 break-words text-sm not-italic leading-5 text-slate-600">
                <p>{address.line1}</p>
                {address.line2 && <p>{address.line2}</p>}
                <p>{address.city}, {address.state} {address.pincode}</p>
              </address>

              {deleteId === address.id ? (
                <div className="mt-5 rounded border border-red-200 bg-red-50 p-3">
                  <p className="text-sm font-medium text-red-900">Delete this saved address?</p>
                  <p className="mt-1 text-xs leading-5 text-red-800">This cannot be undone.</p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setDeleteId(null)}
                      disabled={busyAddressId === address.id}
                      className="min-h-10 flex-1 rounded border border-silver bg-white px-3 text-sm font-medium text-navy-dark hover:bg-light-bg disabled:opacity-60"
                    >
                      Keep address
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAddress(address)}
                      disabled={busyAddressId === address.id}
                      className="min-h-10 flex-1 rounded bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {busyAddressId === address.id ? 'Deleting…' : 'Delete address'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-silver pt-4">
                  {!address.is_default && (
                    <button
                      type="button"
                      onClick={() => void setDefaultAddress(address.id)}
                      disabled={busyAddressId !== null || saving}
                      className="min-h-10 rounded px-2 text-xs font-semibold text-green-primary underline-offset-2 hover:underline disabled:opacity-50"
                    >
                      {busyAddressId === address.id ? 'Setting default…' : 'Set as default'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(address)}
                    disabled={busyAddressId !== null || saving}
                    className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded px-2 text-xs font-semibold text-navy-dark hover:bg-light-bg disabled:opacity-50"
                  >
                    <Pencil size={14} aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError('')
                      setNotice('')
                      setDeleteId(address.id)
                    }}
                    disabled={busyAddressId !== null || saving}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded px-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
