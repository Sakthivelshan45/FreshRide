export default function OrdersLoading() {
  return (
    <section aria-label="Loading orders" aria-busy="true" className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-6 lg:px-8">
      <div className="mb-3 flex justify-end">
        <div className="h-9 w-36 animate-pulse rounded-lg bg-slate-100" />
      </div>
      <div className="mb-4 h-12 animate-pulse rounded-xl border border-silver bg-white" />
      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-32 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-44 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="h-11 w-full animate-pulse rounded-xl border border-silver bg-white sm:max-w-sm" />
      </header>
      <div className="mb-4 flex gap-2 overflow-hidden pb-2">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-10 w-24 shrink-0 animate-pulse rounded-full bg-slate-100" />
        ))}
      </div>
      <div className="hidden grid-cols-[minmax(130px,1fr)_minmax(120px,.85fr)_minmax(190px,1.35fr)_minmax(80px,.65fr)_minmax(110px,.8fr)_minmax(110px,.8fr)_24px] gap-4 px-4 pb-2 md:grid">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-3 w-16 animate-pulse rounded bg-slate-100" />
        ))}
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="grid min-h-24 grid-cols-2 gap-3 rounded-xl border border-silver bg-white p-4 md:min-h-20 md:grid-cols-[minmax(130px,1fr)_minmax(120px,.85fr)_minmax(190px,1.35fr)_minmax(80px,.65fr)_minmax(110px,.8fr)_minmax(110px,.8fr)]">
            <div className="space-y-2">
              <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
              <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="hidden h-4 w-36 animate-pulse rounded bg-slate-100 md:block" />
            <div className="col-span-2 h-4 w-48 animate-pulse rounded bg-slate-100 md:col-span-1" />
            <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
            <div className="h-7 w-24 animate-pulse rounded-full bg-slate-100" />
            <div className="h-7 w-24 animate-pulse rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    </section>
  )
}
