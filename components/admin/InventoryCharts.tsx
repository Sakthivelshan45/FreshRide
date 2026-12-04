export type HealthSlice = {
  label: string
  value: number
  color: string
}

export function InventorySparklineChart({ values, label }: { values: number[]; label: string }) {
  const width = 88
  const height = 28
  const max = Math.max(1, ...values.map((value) => Math.abs(value)))
  const points = values.map((value, index) => {
    const x = values.length < 2 ? width / 2 : (index / (values.length - 1)) * width
    const y = height - 3 - (Math.abs(value) / max) * (height - 6)
    return `${x},${y}`
  })

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="h-7 w-[5.5rem] overflow-visible text-[#4A7C59]">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
    </svg>
  )
}

export function InventoryHealthRingChart({ slices }: { slices: HealthSlice[] }) {
  const radius = 39
  const circumference = 2 * Math.PI * radius
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  let consumed = 0

  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 100 100" role="img" aria-label={`Stock health: ${slices.map((slice) => `${slice.label} ${slice.value}`).join(', ')}`} className="h-32 w-32 shrink-0 -rotate-90">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#E8EEE9" strokeWidth="12" />
        {total > 0 && slices.map((slice) => {
          const length = (slice.value / total) * circumference
          const offset = consumed
          consumed += length
          return (
            <circle
              key={slice.label}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth="12"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          )
        })}
        <text x="50" y="47" textAnchor="middle" className="rotate-90 fill-[#183628] text-[16px] font-semibold">
          {slices.reduce((sum, slice) => sum + slice.value, 0)}
        </text>
        <text x="50" y="61" textAnchor="middle" className="rotate-90 fill-slate-500 text-[7px]">
          variants
        </text>
      </svg>
      <ul className="space-y-2.5 text-sm">
        {slices.map((slice) => (
          <li key={slice.label} className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: slice.color }} aria-hidden="true" />
            <span className="text-slate-600">{slice.label}</span>
            <span className="ml-auto pl-2 font-semibold tabular-nums text-[#183628]">{slice.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function InventoryLineChartSvg({ values, label }: { values: { date: string; value: number }[]; label: string }) {
  const width = 520
  const height = 150
  const padding = 12
  const max = Math.max(1, ...values.map((entry) => Math.abs(entry.value)))
  const points = values.map((entry, index) => {
    const x = values.length < 2
      ? width / 2
      : padding + (index / (values.length - 1)) * (width - padding * 2)
    const y = height - padding - (Math.abs(entry.value) / max) * (height - padding * 2)
    return { x, y }
  })
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
  const firstDate = values[0]?.date
  const lastDate = values[values.length - 1]?.date

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="h-36 w-full overflow-visible">
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#E2E9E4" />
        <path d={path} fill="none" stroke="#1F6A45" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => (
          <circle key={`${values[index]?.date}-${index}`} cx={point.x} cy={point.y} r="3" fill="#1F6A45" />
        ))}
      </svg>
      <div className="flex justify-between text-[11px] text-slate-500">
        <span>{firstDate ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(`${firstDate}T00:00:00`)) : 'No movement yet'}</span>
        <span>{lastDate ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(`${lastDate}T00:00:00`)) : ''}</span>
      </div>
    </div>
  )
}

