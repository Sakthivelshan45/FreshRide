import Link from 'next/link'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import ButterflyCoPilot from '@/components/account/ButterflyCoPilot'

export default function AdminFlightPass() {
  return (
    <section
      aria-labelledby="admin-flight-pass-title"
      className="grid grid-cols-[1.55fr_0.85fr] overflow-hidden rounded-xl border border-[#D5E1D8] bg-[#1A4731] shadow-[0_10px_28px_rgba(26,71,49,0.10)] sm:grid-cols-[1.6fr_1fr] md:min-h-[205px] md:grid-cols-[1.7fr_1fr]"
    >
      <div className="flex flex-col items-start justify-center bg-[#1A4731] px-3 py-3 sm:px-8 sm:py-7">
        <div className="flex flex-wrap items-center gap-1.5 text-[7px] font-bold uppercase tracking-[0.08em] text-[#C7D8CC] sm:text-[9px] sm:tracking-[0.16em]">
          <ShieldCheck size={12} aria-hidden="true" />
          <span>BUTTERFLY FRESH RIDE / ADMIN PANEL</span>
        </div>
        <h2 id="admin-flight-pass-title" className="mt-1.5 font-serif text-base leading-tight text-white sm:mt-2 sm:text-2xl">
          Welcome back to the Admin Panel
        </h2>
        <p className="mt-1.5 text-[10px] leading-4 text-[#D2DED5] sm:mt-2 sm:text-[13px] sm:leading-5">
          Manage orders, stock and your store in one place.
        </p>
        <Link
          href="/admin"
          aria-label="Open admin panel"
          className="group mt-2.5 inline-flex min-h-8 items-center gap-2 rounded-md bg-white py-1 pl-3 pr-1 text-[8px] font-bold tracking-[0.1em] text-[#1A4731] transition-colors hover:bg-[#F4F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A4731] sm:mt-4 sm:min-h-9 sm:gap-3 sm:py-1.5 sm:pl-4 sm:pr-1.5 sm:text-[9px] sm:tracking-[0.12em]"
        >
          <span>CLICK HERE TO OPEN ADMIN PANEL</span>
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[#1A4731] text-white transition-transform group-hover:translate-x-1 group-focus-visible:translate-x-1 sm:h-7 sm:w-7">
            <ArrowRight size={13} aria-hidden="true" />
          </span>
        </Link>
      </div>
      <div className="relative flex min-h-[126px] items-center justify-center overflow-hidden bg-[#E5EFE8] sm:min-h-[150px] md:min-h-0">
        <span
          aria-hidden="true"
          className="absolute h-[138px] w-[138px] rounded-full border border-dashed border-[#8FB99A]/75"
        />
        <span
          aria-hidden="true"
          className="absolute h-[92px] w-[92px] rounded-full bg-white/85"
        />
        <ButterflyCoPilot />
        <span className="account-butterfly-orbit-dot absolute left-1/2 top-1/2 h-0 w-0">
          <span className="absolute -left-1 -top-[4.25rem] h-2 w-2 rounded-full bg-[#C8A96E] shadow-[0_0_0_3px_rgba(200,169,110,0.14)]" />
        </span>
      </div>
    </section>
  )
}
