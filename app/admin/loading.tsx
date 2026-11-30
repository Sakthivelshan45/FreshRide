export default function AdminLoading() {
  return (
    <div role="status" aria-label="Loading admin page" className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-[1480px] animate-pulse motion-reduce:animate-none">
        <div className="mb-6 h-8 w-48 rounded bg-slate-200" />
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-32 rounded-xl border border-slate-200 bg-white p-5">
              <div className="h-4 w-28 rounded bg-slate-200" />
              <div className="mt-5 h-7 w-36 rounded bg-slate-100" />
              <div className="mt-3 h-3 w-24 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="mb-6 grid gap-3 lg:grid-cols-2">
          <div className="h-64 rounded-xl border border-slate-200 bg-white" />
          <div className="h-64 rounded-xl border border-slate-200 bg-white" />
        </div>
        <div className="h-80 rounded-xl border border-slate-200 bg-white" />
        <span className="sr-only">Loading admin content…</span>
      </div>
    </div>
  )
}
