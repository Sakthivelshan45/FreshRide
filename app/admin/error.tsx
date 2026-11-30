'use client'

import { useEffect } from 'react'
import { AlertTriangle, RotateCw } from 'lucide-react'

export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => {
    console.error('Admin page failed to load:', error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700">
          <AlertTriangle aria-hidden="true" size={22} />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-[#183628]">This admin page could not load</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Please check the connection and try again. Your store data has not been changed.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1F4D3A] px-4 text-sm font-medium text-white transition hover:bg-[#2F6B52] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6B52] focus-visible:ring-offset-2"
        >
          <RotateCw aria-hidden="true" size={15} />
          Retry
        </button>
      </div>
    </div>
  )
}
