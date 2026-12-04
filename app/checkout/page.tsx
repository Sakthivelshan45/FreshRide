'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { checkoutSchema, type CheckoutFormData } from '@/lib/validations/schemas'
import { useCartStore } from '@/hooks/useCartStore'
import { formatPrice, INDIAN_STATES } from '@/lib/utils/helpers'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import PayButton from '@/components/checkout/PayButton'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { ShieldCheck, Truck, CreditCard } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Address } from '@/types/database'

export default function CheckoutPage() {
  const { items, getSubtotal, getDiscount, getShipping, getTotal, couponCode, clearCart } = useCartStore()
  const router = useRouter()
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState('')
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([])
  const [addressesLoaded, setAddressesLoaded] = useState(false)
  const [savedAddressError, setSavedAddressError] = useState('')
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const orderSubmitted = useRef(false)
  const markOrderSubmitted = useCallback(() => {
    orderSubmitted.current = true
  }, [])

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    formState: { errors, isValid },
  } = useForm<CheckoutFormData>({
    resolver: zodResolver(checkoutSchema),
    mode: 'onTouched',
    defaultValues: { paymentMethod: 'razorpay' },
  })

  const formValues = useWatch({ control })
  const paymentMethod = formValues?.paymentMethod

  const applySavedAddress = useCallback((address: Address, email = '') => {
    const phoneDigits = address.phone?.replace(/\D/g, '') ?? ''
    const phone = phoneDigits.length === 12 && phoneDigits.startsWith('91')
      ? phoneDigits.slice(2)
      : phoneDigits
    setSelectedAddressId(address.id)
    setValue('fullName', address.name, { shouldValidate: true })
    setValue('phone', phone, { shouldValidate: true })
    setValue('addressLine1', address.line1, { shouldValidate: true })
    setValue('addressLine2', address.line2 ?? '', { shouldValidate: true })
    setValue('city', address.city, { shouldValidate: true })
    setValue('state', address.state, { shouldValidate: true })
    setValue('pincode', address.pincode, { shouldValidate: true })
    if (email && !getValues('email')) {
      setValue('email', email, { shouldValidate: true })
    }
  }, [getValues, setValue])

  useEffect(() => {
    let cancelled = false

    async function loadSavedAddresses() {
      try {
        const supabase = createClient()
        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError) throw userError
        if (!user) return

        const { data, error: addressError } = await supabase
          .from('addresses')
          .select('id, user_id, name, phone, line1, line2, city, state, pincode, is_default, created_at')
          .eq('user_id', user.id)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false })
        if (addressError) throw addressError
        if (cancelled) return

        setSavedAddresses(data ?? [])
        const defaultAddress = data?.find((address) => address.is_default) ?? data?.[0]
        if (defaultAddress) {
          const currentValues = getValues()
          const hasStartedEnteringDetails = [
            currentValues.fullName,
            currentValues.email,
            currentValues.phone,
            currentValues.addressLine1,
            currentValues.addressLine2,
            currentValues.city,
            currentValues.state,
            currentValues.pincode,
            currentValues.notes,
            currentValues.buyerBusinessName,
            currentValues.buyerGstin,
          ].some((value) => Boolean(value?.trim()))
          if (!hasStartedEnteringDetails) applySavedAddress(defaultAddress, user.email ?? '')
        }
      } catch (loadError) {
        if (cancelled) return
        console.error('Checkout saved addresses load failed:', loadError)
        setSavedAddressError('We could not load your saved addresses. You can still enter your delivery details below.')
      } finally {
        if (!cancelled) setAddressesLoaded(true)
      }
    }

    void loadSavedAddresses()
    return () => {
      cancelled = true
    }
  }, [applySavedAddress, getValues])

  useEffect(() => {
    if (items.length === 0 && !orderSubmitted.current) router.replace('/cart')
  }, [items.length, router])

  const onSubmitCOD = async (formData: CheckoutFormData) => {
    if (items.length === 0) return
    setPlacing(true)
    setError('')

    try {
      const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formData,
          items,
          subtotal: getSubtotal(),
          discount: getDiscount(),
          shipping: getShipping(),
          total: getTotal(),
          couponCode: couponCode || undefined,
        }),
      })

      const orderData = await orderRes.json()
      if (!orderData.success) throw new Error(orderData.error)

      orderSubmitted.current = true
      const confirmationParams = new URLSearchParams({
        payment: 'cod',
        orderNumber: orderData.orderNumber,
      })
      for (const item of items.slice(0, 5)) {
        confirmationParams.append(
          'item',
          `${item.name} — ${item.variantName} × ${item.quantity}`
        )
      }
      if (items.length > 5) confirmationParams.set('moreItems', String(items.length - 5))
      router.push(`/orders/${orderData.orderId}?${confirmationParams.toString()}`)
      clearCart()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setError(message)
      setPlacing(false)
    }
  }

  const onFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    void handleSubmit(onSubmitCOD)(event)
  }

  // Get the current form values for PayButton (Razorpay)
  const customerDetails = {
    fullName: formValues?.fullName || '',
    email: formValues?.email || '',
    phone: formValues?.phone || '',
    addressLine1: formValues?.addressLine1 || '',
    addressLine2: formValues?.addressLine2 || '',
    city: formValues?.city || '',
    state: formValues?.state || '',
    pincode: formValues?.pincode || '',
    notes: formValues?.notes || '',
    buyerBusinessName: formValues?.buyerBusinessName || '',
    buyerGstin: formValues?.buyerGstin || '',
  }

  if (items.length === 0) return null

  return (
    <>
      <Navbar />
      <main className="pt-24 min-h-screen bg-light-bg">
        <div className="container-wide section-padding">
          <h1 className="font-serif text-4xl text-navy-dark mb-10">Checkout</h1>

          <form onSubmit={onFormSubmit}>
            <div className="grid lg:grid-cols-3 gap-8">
              {/* Left: Shipping Details */}
              <div className="lg:col-span-2 space-y-6">
                {/* Shipping details */}
                <div className="bg-white border border-silver p-6">
                  <h2 className="font-serif text-xl text-navy-dark mb-5 flex items-center gap-2">
                    <Truck size={20} className="text-green-primary" />
                    Delivery Details
                  </h2>
                  {savedAddressError && (
                    <p role="status" className="mb-5 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      {savedAddressError}
                    </p>
                  )}
                  {!addressesLoaded && (
                    <p role="status" className="mb-5 text-sm text-green-secondary">Checking for saved addresses…</p>
                  )}
                  {addressesLoaded && savedAddresses.length > 0 && (
                    <fieldset className="mb-6 border-b border-silver pb-5">
                      <legend className="text-sm font-semibold text-navy-dark">Choose a saved address</legend>
                      <p className="mb-3 mt-1 text-xs leading-5 text-green-secondary">
                        Your default address is selected automatically. You can change the selection or edit any details below.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {savedAddresses.map((address) => (
                          <label
                            key={address.id}
                            className={`flex min-w-0 cursor-pointer gap-3 rounded border p-3 transition-colors ${
                              selectedAddressId === address.id
                                ? 'border-green-primary bg-green-50'
                                : 'border-silver hover:border-green-light'
                            }`}
                          >
                            <input
                              type="radio"
                              name="savedAddress"
                              value={address.id}
                              checked={selectedAddressId === address.id}
                              onChange={() => applySavedAddress(address)}
                              className="mt-1 h-4 w-4 shrink-0 accent-[#1A4731]"
                            />
                            <span className="min-w-0 text-sm">
                              <span className="flex flex-wrap items-center gap-2 font-semibold text-navy-dark">
                                {address.name}
                                {address.is_default && (
                                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-green-primary">
                                    Default
                                  </span>
                                )}
                              </span>
                              <span className="mt-1 block break-words text-xs leading-5 text-green-secondary">
                                {[address.line1, address.line2, `${address.city}, ${address.state} ${address.pincode}`]
                                  .filter(Boolean)
                                  .join(', ')}
                              </span>
                              {address.phone && (
                                <span className="mt-1 block text-xs text-green-secondary">{address.phone}</span>
                              )}
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <div className="grid sm:grid-cols-2 gap-4">
                    {/* Full Name */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Full Name *</label>
                      <input {...register('fullName')} id="checkout-name" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" />
                      {errors.fullName && <p className="text-red-500 text-xs mt-1">{errors.fullName.message}</p>}
                    </div>
                    {/* Email */}
                    <div>
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Email *</label>
                      <input {...register('email')} type="email" id="checkout-email" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" />
                      {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
                    </div>
                    {/* Phone */}
                    <div>
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Mobile Number *</label>
                      <input {...register('phone')} type="tel" id="checkout-phone" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" />
                      {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone.message}</p>}
                    </div>
                    {/* Address line 1 */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Address Line 1 *</label>
                      <input {...register('addressLine1')} id="checkout-addr1" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" />
                      {errors.addressLine1 && <p className="text-red-500 text-xs mt-1">{errors.addressLine1.message}</p>}
                    </div>
                    {/* Address line 2 */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Address Line 2</label>
                      <input {...register('addressLine2')} id="checkout-addr2" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" placeholder="Apartment, flat, landmark (optional)" />
                    </div>
                    {/* City */}
                    <div>
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">City *</label>
                      <input {...register('city')} id="checkout-city" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" />
                      {errors.city && <p className="text-red-500 text-xs mt-1">{errors.city.message}</p>}
                    </div>
                    {/* Pincode */}
                    <div>
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">PIN Code *</label>
                      <input {...register('pincode')} id="checkout-pin" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" maxLength={6} />
                      {errors.pincode && <p className="text-red-500 text-xs mt-1">{errors.pincode.message}</p>}
                    </div>
                    {/* State */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">State *</label>
                      <select {...register('state')} id="checkout-state" className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary bg-white">
                        <option value="">Select State</option>
                        {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      {errors.state && <p className="text-red-500 text-xs mt-1">{errors.state.message}</p>}
                    </div>
                    {/* Notes */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Order Notes</label>
                      <textarea {...register('notes')} id="checkout-notes" rows={2} className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary resize-none" placeholder="Any special delivery instructions..." />
                    </div>
                    <div className="sm:col-span-2 border-t border-silver pt-4">
                      <h3 className="text-sm font-semibold text-navy-dark">Business purchase (optional)</h3>
                      <p className="mt-1 text-xs text-green-secondary">Add your business details if you need them printed on the GST invoice.</p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">Business name</label>
                      <input {...register('buyerBusinessName')} id="checkout-business-name" maxLength={120} className="w-full border border-silver px-4 py-3 text-sm focus:outline-none focus:border-green-primary" />
                      {errors.buyerBusinessName && <p className="text-red-500 text-xs mt-1">{errors.buyerBusinessName.message}</p>}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-dark mb-1.5 uppercase tracking-wide">GSTIN</label>
                      <input {...register('buyerGstin')} id="checkout-buyer-gstin" maxLength={15} autoCapitalize="characters" className="w-full border border-silver px-4 py-3 text-sm uppercase focus:outline-none focus:border-green-primary" placeholder="15-character GSTIN" />
                      {errors.buyerGstin && <p className="text-red-500 text-xs mt-1">{errors.buyerGstin.message}</p>}
                    </div>
                  </div>
                </div>

                {/* Payment method selection */}
                <div className="bg-white border border-silver p-6">
                  <h2 className="font-serif text-xl text-navy-dark mb-5 flex items-center gap-2">
                    <CreditCard size={20} className="text-green-primary" />
                    Payment Method
                  </h2>
                  <div className="space-y-3">
                    <label className={`flex items-center gap-4 p-4 border-2 cursor-pointer transition-colors ${paymentMethod === 'razorpay' ? 'border-green-primary bg-light-bg' : 'border-silver hover:border-green-light'}`}>
                      <input type="radio" {...register('paymentMethod')} value="razorpay" className="accent-[#1A4731]" />
                      <div>
                        <p className="font-medium text-sm text-navy-dark">Pay Online (Razorpay)</p>
                        <p className="text-xs text-green-secondary">UPI, Debit/Credit Cards, Net Banking, Wallets</p>
                      </div>
                    </label>
                    <label className={`flex items-center gap-4 p-4 border-2 cursor-pointer transition-colors ${paymentMethod === 'cod' ? 'border-green-primary bg-light-bg' : 'border-silver hover:border-green-light'}`}>
                      <input type="radio" {...register('paymentMethod')} value="cod" className="accent-[#1A4731]" />
                      <div>
                        <p className="font-medium text-sm text-navy-dark">Cash on Delivery</p>
                        <p className="text-xs text-green-secondary">Pay when your order arrives — No advance payment needed</p>
                      </div>
                    </label>
                  </div>
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-600 text-sm p-4">
                    {error}
                  </div>
                )}
              </div>

              {/* Right: Order summary */}
              <div className="space-y-4">
                <div className="bg-white border border-silver p-5">
                  <h3 className="font-serif text-xl text-navy-dark mb-5">Order Summary</h3>
                  <div className="space-y-4 mb-5">
                    {items.map((item) => (
                      <div key={item.variantId} className="flex gap-3">
                        <div className="relative w-12 h-12 flex-shrink-0 bg-light-bg">
                          {item.image && <Image src={item.image} alt={item.name} fill sizes="64px" className="object-cover" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-navy-dark truncate">{item.variantName}</p>
                          <p className="text-xs text-green-secondary">Qty: {item.quantity}</p>
                        </div>
                        <span className="text-xs font-medium text-navy-dark">{formatPrice(item.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 text-sm border-t border-silver pt-4">
                    <div className="flex justify-between text-green-secondary">
                      <span>Subtotal</span><span>{formatPrice(getSubtotal())}</span>
                    </div>
                    {getDiscount() > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Discount</span><span>-{formatPrice(getDiscount())}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-green-secondary">
                      <span>Shipping</span>
                      <span>{getShipping() === 0 ? <span className="text-green-600">Free</span> : formatPrice(getShipping())}</span>
                    </div>
                    <div className="flex justify-between font-bold text-navy-dark text-base border-t border-silver pt-2">
                      <span>Total</span><span>{formatPrice(getTotal())}</span>
                    </div>
                  </div>

                  {/* Payment buttons */}
                  <div className="mt-6">
                    {paymentMethod === 'razorpay' ? (
                      <PayButton
                        customer={customerDetails}
                        disabled={!isValid}
                        onOrderVerified={markOrderSubmitted}
                      />
                    ) : (
                      <>
                        <button
                          type="submit"
                          id="checkout-place-order"
                          disabled={placing}
                          className="btn-primary w-full justify-center disabled:opacity-60"
                        >
                          <ShieldCheck size={16} />
                          {placing ? 'Processing...' : 'Place Order (COD)'}
                        </button>
                        <div className="mt-4 flex items-center gap-2 text-xs text-green-light justify-center">
                          <ShieldCheck size={12} />
                          <span>Secured by 256-bit SSL encryption</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </>
  )
}
