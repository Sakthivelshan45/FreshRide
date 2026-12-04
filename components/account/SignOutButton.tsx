'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function SignOutButton({ className = '' }: { className?: string }) {
  const router = useRouter()

  const signOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/')
    router.refresh()
  }

  return (
    <button
      onClick={signOut}
      className={`btn-outline min-h-11 justify-center rounded-lg border-silver px-4 py-2 text-xs tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary focus-visible:ring-offset-2 ${className}`}
    >
      <LogOut size={15} />
      Sign out
    </button>
  )
}
