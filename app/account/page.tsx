import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { User, ShoppingBag, MapPin, ArrowLeft, ArrowRight, LockKeyhole, Plane, ShieldCheck, Sparkles } from 'lucide-react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import SignOutButton from '@/components/account/SignOutButton'
import AdminFlightPass from '@/components/account/AdminFlightPass'

export const metadata: Metadata = { title: 'My Account | Butterfly Fresh Ride' }

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmed?: string }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/account/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, is_admin, is_active, avatar_path')
    .eq('id', user.id)
    .single()
  const typedProfile = profile
  let avatarUrl: string | null = null

  if (typedProfile?.avatar_path) {
    const { data: avatar, error } = await supabase
      .storage
      .from('profile-avatars')
      .createSignedUrl(typedProfile.avatar_path, 60 * 60)

    if (error) {
      console.error('Account profile photo URL creation failed:', error)
      throw new Error('Could not load profile photo.')
    }

    avatarUrl = avatar.signedUrl
  }

  const { confirmed } = await searchParams
  const metadataName = user.user_metadata.full_name
  const accountName =
    typedProfile?.full_name?.trim() ||
    (typeof metadataName === 'string' ? metadataName.trim() : '') ||
    user.email?.split('@')[0] ||
    'Customer'
  const firstName = accountName.trim().split(/\s+/)[0]
  const isAdmin = Boolean(typedProfile?.is_admin && typedProfile.is_active)

  return (
    <div className="account-page-shell">
      <header className="account-page-header h-[52px] border-b border-[#E9EDE9] bg-white">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/images/logo1.png" alt="" width={28} height={28} priority />
            <span className="font-serif text-sm font-semibold tracking-tight text-[#23372D]">
              Butterfly Fresh Ride
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[#1A4731] px-3 text-[9px] font-bold tracking-[0.1em] text-[#1A4731] transition-colors hover:bg-[#1A4731] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] focus-visible:ring-offset-2"
          >
            <ArrowLeft size={12} aria-hidden="true" />
            BACK TO SITE
          </Link>
        </div>
      </header>
      <main className="account-page-main min-h-0 flex-1 overflow-hidden bg-[#F3F6F3]">
        <div className="account-page-content mx-auto h-full min-h-0 w-full max-w-6xl overflow-hidden px-4 py-3 sm:px-6 sm:py-5 lg:px-8">
          <div className="flex items-center gap-3 sm:gap-4">
            <span aria-hidden="true" className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#1A4731] font-serif text-lg text-white sm:h-12 sm:w-12 sm:text-xl">
              {avatarUrl ? (
                <Image src={avatarUrl} alt="" fill sizes="48px" unoptimized className="object-cover" />
              ) : (
                accountName.trim().charAt(0).toUpperCase() || 'U'
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="font-serif text-2xl leading-tight text-[#1B3628] sm:text-4xl">
                  My Account
                </h1>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E9CE] px-2 py-1 text-[8px] font-bold tracking-[0.1em] text-[#80652E]">
                    <ShieldCheck size={10} aria-hidden="true" />
                    ADMIN
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-[#586B60]">
                Signed in as <span className="font-semibold text-[#384F42]">{firstName}</span>
              </p>
            </div>
          </div>
          {confirmed === 'true' && (
            <div role="status" className="mt-2 border border-green-primary bg-green-light px-3 py-2 text-xs leading-4 text-green-primary">
              Your email has been confirmed successfully. Welcome to Butterfly Fresh Ride!
            </div>
          )}
          <section className="mt-3 sm:mt-6" aria-labelledby="your-account-title">
            <h2 id="your-account-title" className="eyebrow text-[9px] tracking-[0.16em]">
              YOUR ACCOUNT
            </h2>
            <nav aria-label="Account navigation" className="mt-1.5 grid grid-cols-1 gap-2 sm:mt-2 sm:grid-cols-3 sm:gap-3">
              {[
                { icon: User, label: 'Profile', desc: 'Manage your personal details', href: '/account/profile' },
                { icon: ShoppingBag, label: 'My Orders', desc: 'View your order history', href: '/account/orders' },
                { icon: MapPin, label: 'Addresses', desc: 'Manage delivery addresses', href: '/account/addresses' },
              ].map(({ icon: Icon, label, desc, href }) => (
                <Link
                  key={label}
                  href={href}
                  className="group relative flex min-h-16 items-center gap-2 rounded-xl border border-[#E5EBE6] bg-white p-3 shadow-[0_1px_2px_rgba(26,71,49,0.03)] transition hover:-translate-y-0.5 hover:border-[#C8D6CB] hover:shadow-[0_6px_18px_rgba(26,71,49,0.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4731] focus-visible:ring-offset-2 sm:min-h-[138px] sm:gap-3 sm:p-5 sm:block"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E7EFE9] text-[#315D43] sm:mb-5 sm:h-9 sm:w-9">
                    <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 pr-6 sm:block sm:pr-0">
                    <span className="block font-serif text-sm text-[#1F3428] sm:text-lg">{label}</span>
                    <span className="mt-1 hidden text-[11px] leading-4 text-[#596B60] sm:block">{desc}</span>
                  </span>
                  <span className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full border border-[#E1E8E2] text-[#315D43] transition-colors group-hover:border-[#315D43] group-hover:bg-[#315D43] group-hover:text-white sm:right-4 sm:top-4 sm:h-7 sm:w-7 sm:translate-y-0">
                    <ArrowRight size={11} aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </nav>
          </section>
          {isAdmin ? (
            <section className="mt-3 sm:mt-6" aria-labelledby="store-management-title">
              <div className="flex items-center gap-3">
                <h2 id="store-management-title" className="eyebrow text-[9px] tracking-[0.16em]">
                  STORE MANAGEMENT
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E7ECE7] px-2.5 py-1 text-[9px] font-medium text-[#52665A]">
                  <LockKeyhole size={10} aria-hidden="true" />
                  Staff only
                </span>
              </div>
              <div className="mt-1.5 sm:mt-2">
                <AdminFlightPass />
              </div>
            </section>
          ) : (
            <aside
              aria-label="Travel inspiration"
              className="mt-3 flex min-h-24 items-center gap-4 rounded-xl border border-[#E5EBE6] bg-white px-4 py-4 sm:mt-6 sm:min-h-[140px] sm:px-5 sm:py-6 md:min-h-[205px]"
            >
              <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E7EFE9] text-[#315D43]">
                <Plane size={20} aria-hidden="true" />
                <Sparkles size={11} aria-hidden="true" className="absolute -right-1 -top-1 text-[#C8A96E]" />
              </span>
              <span>
                <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-green-secondary">
                  A little travel note
                </span>
                <span className="mt-1 block font-serif text-lg text-[#1F3428]">
                  Good journeys start with good rest.
                </span>
              </span>
            </aside>
          )}
          <footer className="account-page-footer flex shrink-0 items-center justify-between border-t border-[#E1E8E2] pt-2 sm:pt-4">
            <SignOutButton className="min-h-8 w-auto border-0 bg-transparent px-0 py-0 text-[11px] normal-case tracking-normal text-[#B42318] hover:bg-transparent hover:text-[#8F1D14]" />
            <p className="whitespace-nowrap text-[8px] text-[#75867B] sm:text-[9px]">Travel Comfort. Simplified.</p>
          </footer>
        </div>
      </main>
    </div>
  )
}
