'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function UpdatePasswordPage() {
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasSession, setHasSession] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(false)

  useEffect(() => {
    let active = true

    async function checkRecoverySession() {
      try {
        const supabase = createClient()
        const { data, error: sessionError } = await supabase.auth.getUser()
        if (!active) return

        if (sessionError) {
          setError('We could not verify this reset link. Request a new one and try again.')
          setHasSession(false)
        } else {
          setHasSession(Boolean(data.user))
        }
      } catch {
        if (active) {
          setError('We could not verify this reset link. Check your connection or request a new one.')
          setHasSession(false)
        }
      } finally {
        if (active) setCheckingSession(false)
      }
    }

    void checkRecoverySession()
    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Your password must be at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      setUpdated(true)
      setPassword('')
      setConfirmPassword('')
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update your password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-light-bg p-4">
      <div className="w-full max-w-md border border-silver bg-white shadow-sm">
        <div className="bg-green-primary p-8 text-center">
          <div className="relative mx-auto mb-3 h-12 w-12">
            <Image src="/images/logo1.png" alt="Butterfly Fresh Ride" fill sizes="48px" className="object-contain" />
          </div>
          <h1 className="font-serif text-2xl text-white">Choose a New Password</h1>
        </div>

        <div className="p-8">
          {checkingSession ? (
            <p role="status" className="text-center text-sm text-green-secondary">Verifying your reset link…</p>
          ) : updated ? (
            <div className="text-center">
              <p className="mb-3 text-2xl text-green-primary" aria-hidden="true">✓</p>
              <h2 className="mb-2 font-medium text-navy-dark">Password updated</h2>
              <p role="status" className="text-sm text-green-secondary">Your password has been changed. You can now sign in with it.</p>
              <Link href="/account/login" className="btn-primary mt-6 w-full justify-center">
                Continue to Sign In
              </Link>
            </div>
          ) : !hasSession ? (
            <div className="text-center">
              <p role="alert" className="text-sm text-red-700">
                {error || 'This password reset link is invalid, expired, or already used.'}
              </p>
              <Link href="/account/reset-password" className="btn-primary mt-6 w-full justify-center">
                Request a New Reset Link
              </Link>
              <Link href="/account/login" className="mt-4 block text-sm text-green-secondary hover:text-green-primary">
                Back to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
              <p className="text-sm text-green-secondary">Choose a new password with at least 8 characters.</p>
              <div>
                <label htmlFor="new-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-dark">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full border border-silver px-4 py-3 text-sm focus:border-green-primary focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="confirm-new-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-dark">
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full border border-silver px-4 py-3 text-sm focus:border-green-primary focus:outline-none"
                />
              </div>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center disabled:opacity-60">
                {loading ? 'Updating password…' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
