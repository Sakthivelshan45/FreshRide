export default function InventoryLoading() {
  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8" aria-label="Loading inventory">
      <div className="animate-pulse space-y-2">
        <div className="h-4 w-32 rounded bg-slate-200" />
        <div className="h-9 w-56 rounded bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl bg-slate-200" />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200" />
      </div>
      <div className="h-[34rem] animate-pulse rounded-2xl bg-slate-200" />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    </div>
  )
}
