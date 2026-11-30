'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function AdminSignOutButton({ variant = 'sidebar' }: { variant?: 'sidebar' | 'profile' }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const signOut = async () => {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const supabase = createClient()
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
    } catch (signOutError) {
      console.error('Admin sign out failed:', signOutError)
      setError('Could not sign out. Please try again.')
      setPending(false)
      return
    }
    router.replace('/')
    router.refresh()
  }

  return (
    <div>
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60 ${
          variant === 'profile'
            ? 'text-slate-700 hover:bg-rose-50 hover:text-rose-700 focus-visible:ring-rose-600'
            : 'text-green-50 hover:bg-white/10 hover:text-white focus-visible:ring-white'
        }`}
      >
        <LogOut aria-hidden="true" size={16} />
        {pending ? 'Signing out...' : 'Sign out'}
      </button>
      {error && <p role="alert" className={`px-3 pt-1 text-xs ${variant === 'profile' ? 'text-rose-700' : 'text-rose-200'}`}>{error}</p>}
    </div>
  )
}
