export default function SalesMapLoading() {
  return (
    <div role="status" aria-label="Loading sales map" className="min-w-0 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1480px] animate-pulse motion-reduce:animate-none">
        <div className="mb-6 h-8 w-64 rounded bg-slate-200" />
        <div className="mb-5 h-12 rounded-xl bg-slate-200" />
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="h-24 rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="h-[520px] rounded-2xl border border-slate-200 bg-white" />
          <div className="h-[520px] rounded-2xl border border-slate-200 bg-white" />
        </div>
        <span className="sr-only">Loading sales map data…</span>
      </div>
    </div>
  )
}
