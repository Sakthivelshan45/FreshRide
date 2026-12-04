'use client'

export default function InventoryError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-[#183628]">Inventory didn’t load</h1>
        <p className="mt-2 text-sm text-slate-600">We couldn’t retrieve the inventory data. Please try again.</p>
        <button type="button" onClick={reset} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1A4731] px-5 text-sm font-semibold text-white hover:bg-[#286342] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] focus-visible:ring-offset-2">
          Try again
        </button>
      </div>
    </div>
  )
}
