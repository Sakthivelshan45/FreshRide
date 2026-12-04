import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const tokenHash = requestUrl.searchParams.get('token_hash')
  const type = requestUrl.searchParams.get('type')
  const isRecoveryFlow =
    requestUrl.searchParams.get('next') === '/account/update-password' ||
    type === 'recovery'

  const supabase = await createClient()
  let error = null

  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code)
    error = result.error
  } else if (tokenHash && (type === 'signup' || type === 'email' || type === 'recovery')) {
    const result = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    })
    error = result.error
  } else {
    error = new Error('Invalid confirmation link')
  }

  if (error) {
    const destination = isRecoveryFlow
      ? '/account/update-password'
      : '/account/login?confirmed=failed'
    return NextResponse.redirect(new URL(destination, requestUrl.origin))
  }

  const destination = isRecoveryFlow
    ? '/account/update-password'
    : '/account?confirmed=true'
  return NextResponse.redirect(new URL(destination, requestUrl.origin))
}
