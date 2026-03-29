'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAppPreferences } from '../../../components/providers/app-preferences-provider'
import { BrandMark } from '../../../components/ui/brand-mark'
import { getTranslation } from '../../../lib/translations'
import { supabase } from '../../../lib/supabase'

type AuthCallbackShellProps = {
  caption: string
  loadingLabel: string
  title: string
  description: string
}

function AuthCallbackShell({
  caption,
  loadingLabel,
  title,
  description,
}: AuthCallbackShellProps) {
  return (
    <main className="min-h-screen px-4 py-4 sm:px-6 xl:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[960px] items-center justify-center">
        <section className="premium-panel relative w-full max-w-[680px] overflow-hidden rounded-[34px] p-6 sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.08),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(76,144,244,0.12),transparent_28%)]" />

          <div className="relative">
            <BrandMark label="Nacom VMSG" caption={caption} />

            <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.34em] text-[color:var(--accent-strong)]">
              {loadingLabel}
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-[color:var(--text-primary)] sm:text-[2.7rem]">
              {title}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-8 text-[color:var(--text-secondary)]">
              {description}
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}

function AuthCallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { language } = useAppPreferences()
  const text = getTranslation(language)

  const title =
    language === 'tr' ? 'Google oturumu tamamlanıyor' : 'Finishing Google sign-in'
  const description =
    language === 'tr'
      ? 'Kimliğiniz doğrulanıyor. Birkaç saniye içinde sohbet alanına yönlendirileceksiniz.'
      : 'We are verifying your session now. You will be redirected to chat in a moment.'

  useEffect(() => {
    let isMounted = true

    async function finalizeOAuth() {
      const authError = searchParams.get('error')
      const code = searchParams.get('code')
      const nextPath = searchParams.get('next')
      const safeNextPath = nextPath?.startsWith('/') ? nextPath : '/chat'

      if (authError) {
        router.replace('/')
        return
      }

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)

        if (!isMounted) return

        router.replace(error ? '/' : safeNextPath)
        return
      }

      const { data } = await supabase.auth.getUser()

      if (!isMounted) return

      router.replace(data.user ? safeNextPath : '/')
    }

    void finalizeOAuth()

    return () => {
      isMounted = false
    }
  }, [router, searchParams])

  return (
    <AuthCallbackShell
      caption={text.auth.signInTab}
      loadingLabel={text.common.loading}
      title={title}
      description={description}
    />
  )
}

function AuthCallbackFallback() {
  const { language } = useAppPreferences()
  const text = getTranslation(language)

  const title =
    language === 'tr' ? 'Google oturumu hazırlanıyor' : 'Preparing Google sign-in'
  const description =
    language === 'tr'
      ? 'Güvenli yönlendirme tamamlanıyor. Lütfen birkaç saniye bekleyin.'
      : 'The secure redirect is being prepared. Please wait a moment.'

  return (
    <AuthCallbackShell
      caption={text.auth.signInTab}
      loadingLabel={text.common.loading}
      title={title}
      description={description}
    />
  )
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<AuthCallbackFallback />}>
      <AuthCallbackContent />
    </Suspense>
  )
}