'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function SiteContentRealtime() {
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    let active = true
    const channel = supabase
      .channel('public:site-content', { config: { private: false } })
      .on('broadcast', { event: 'content_changed' }, () => {
        if (active) router.refresh()
      })
      .subscribe((status, error) => {
        if (active && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
          console.error('Public site content Realtime subscription failed:', error)
        }
      })

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [router])

  return null
}
