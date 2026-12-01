import { redirect } from 'next/navigation'
import GSTSettingsForm from '@/components/admin/GSTSettingsForm'
import { checkAdminAccess } from '@/lib/admin/authorization'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata = { title: 'Business and GST | Admin' }

export default async function BusinessGSTPage() {
  const access = await checkAdminAccess('owner')
  if (!access.authorized) {
    if (access.status === 500) throw new Error(access.message)
    redirect(access.status === 401 ? '/account/login' : '/admin')
  }

  const supabaseAdmin = createAdminClient()
  const { data: settings, error } = await supabaseAdmin
    .from('gst_settings')
    .select('*')
    .eq('id', true)
    .maybeSingle()

  if (error) {
    console.error('Business and GST settings load failed:', error)
    throw new Error('Could not load business and GST settings.')
  }

  let logoUrl: string | null = null
  if (settings?.logo_path) {
    const { data, error: logoError } = await supabaseAdmin.storage
      .from('business-logos')
      .createSignedUrl(settings.logo_path, 60 * 60)
    if (logoError) {
      console.error('Business logo preview URL creation failed:', logoError)
    } else {
      logoUrl = data.signedUrl
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#183628] sm:text-3xl">Business and GST</h1>
        <p className="mt-1 text-sm text-slate-600">Maintain invoice details, tax defaults and shipping tax treatment.</p>
      </header>
      <GSTSettingsForm initial={settings} initialLogoUrl={logoUrl} />
    </div>
  )
}
