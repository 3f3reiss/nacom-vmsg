'use client'

import { useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BrandMark } from '../../../components/ui/brand-mark'
import { useAppPreferences } from '../../../components/providers/app-preferences-provider'
import { getTranslation } from '../../../lib/translations'
import { supabase } from '../../../lib/supabase'

export default function AuthCallbackPage() {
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

        if (!isMounted) {
          return
        }

        router.replace(error ? '/' : safeNextPath)
        return
      }

      const { data } = await supabase.auth.getUser()

      if (!isMounted) {
        return
      }

      router.replace(data.user ? safeNextPath : '/')
    }

    void finalizeOAuth()

    return () => {
      isMounted = false
    }
  }, [router, searchParams])

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6 xl:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[960px] items-center justify-center">
        <section className="premium-panel relative w-full max-w-[680px] overflow-hidden rounded-[34px] p-6 sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.08),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(76,144,244,0.12),transparent_28%)]" />

          <div className="relative">
            <BrandMark label={text.common.appName} caption={text.auth.signInTab} />

            <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.34em] text-[color:var(--accent-strong)]">
              {text.common.loading}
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
