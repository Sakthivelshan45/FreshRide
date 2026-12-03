'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

type ToastMessage = {
  title: string
  description?: string
  count?: number
}

export function useAdminRealtimeToast() {
  const [message, setMessage] = useState<ToastMessage | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = useCallback((title: string, description?: string, count?: number) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setMessage({ title, description, count })
    timeoutRef.current = setTimeout(() => setMessage(null), 5000)
  }, [])

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
  }, [])

  const toast = message ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-4 top-16 z-[100] flex max-w-[min(26rem,calc(100vw-2rem))] items-center gap-3 rounded-xl border border-emerald-950/10 bg-[#183628] px-4 py-3 text-white shadow-[0_12px_30px_rgba(15,35,25,0.24)] lg:left-[17rem]"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#24563F] text-emerald-100">
        <CheckCircle2 aria-hidden="true" size={18} />
        {message.count && message.count > 0 && (
          <span className="absolute -left-2 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold tabular-nums text-[#183628] ring-2 ring-[#183628]">
            {message.count > 99 ? '99+' : message.count}
          </span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{message.title}</span>
        {message.description && <span className="mt-0.5 block truncate text-xs text-emerald-100/80">{message.description}</span>}
      </span>
    </div>
  ) : null

  return { showToast, toast }
}
