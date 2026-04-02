'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAppPreferences } from '../providers/app-preferences-provider'
import { LanguageToggle } from '../ui/language-toggle'
import { BrandMark } from '../ui/brand-mark'
import { NoticeBanner } from '../ui/notice-banner'
import { getTranslation } from '../../lib/translations'
import { supabase } from '../../lib/supabase'
import { normalizeErrorMessage } from '../../lib/error-utils'

type AuthMode = 'sign-in' | 'sign-up'

export function AuthForm() {
  const router = useRouter()
  const { language, setLanguage } = useAppPreferences()
  const text = getTranslation(language)

  const [mode, setMode] = useState<AuthMode>('sign-in')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false)

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        router.replace('/chat')
      }
    })
  }, [router])

  const isSignUp = mode === 'sign-up'
  const title = useMemo(
    () => (isSignUp ? text.auth.signUpTitle : text.auth.signInTitle),
    [isSignUp, text.auth.signInTitle, text.auth.signUpTitle]
  )
  const description = isSignUp
    ? text.auth.signUpDescription
    : text.auth.signInDescription
  const googleButtonLabel =
    language === 'tr' ? 'Google ile giriş yap' : 'Continue with Google'
  const authDividerLabel = language === 'tr' ? 'veya' : 'or'
  const isBusy = isSubmitting || isGoogleSubmitting

  async function handleSubmit(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault()

    const safeEmail = email.trim()
    const safeName = fullName.trim()

    if (!safeEmail || !password || (isSignUp && !safeName)) {
      return
    }

    setIsSubmitting(true)
    setErrorMessage('')
    setStatusMessage('')

    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({
        email: safeEmail,
        password,
        options: {
          data: {
            name: safeName,
          },
        },
      })

      if (error) {
        setErrorMessage(normalizeErrorMessage(error, language, text.auth.signUpDescription))
        setIsSubmitting(false)
        return
      }

      if (data.session) {
        setStatusMessage(text.auth.successSignUp)
        router.replace('/chat')
        return
      }

      setStatusMessage(text.auth.verifyEmailNotice)
      setIsSubmitting(false)
      return
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: safeEmail,
      password,
    })

    if (error) {
      setErrorMessage(normalizeErrorMessage(error, language, text.auth.signInDescription))
      setIsSubmitting(false)
      return
    }

    setStatusMessage(text.auth.successSignIn)
    router.replace('/chat')
  }

  async function handleGoogleSignIn() {
    setIsGoogleSubmitting(true)
    setErrorMessage('')
    setStatusMessage('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      setErrorMessage(normalizeErrorMessage(error, language, text.auth.signInDescription))
      setIsGoogleSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6 xl:px-8">
      <div className="mx-auto max-w-[1700px]">
        <div className="premium-panel relative min-h-[calc(100vh-2rem)] overflow-hidden rounded-[40px] p-3 sm:p-4">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.1),transparent_24%),radial-gradient(circle_at_84%_18%,rgba(125,183,255,0.12),transparent_22%),radial-gradient(circle_at_18%_88%,rgba(76,144,244,0.1),transparent_20%)]" />
          <div className="absolute left-[8%] top-[10%] h-40 w-40 rounded-full bg-[rgba(125,183,255,0.08)] blur-[80px]" />
          <div className="absolute bottom-[8%] right-[9%] h-44 w-44 rounded-full bg-[rgba(76,144,244,0.08)] blur-[90px]" />

          <div className="relative grid min-h-[calc(100vh-2.75rem)] gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(430px,0.9fr)]">
            <section className="relative overflow-hidden rounded-[34px] border border-[color:var(--border-soft)] bg-[linear-gradient(160deg,color-mix(in_srgb,var(--surface-panel)_97%,white),color-mix(in_srgb,var(--surface-strong)_95%,transparent))] px-6 py-6 shadow-[var(--shadow-soft)] sm:px-8 sm:py-8 lg:px-10 lg:py-10">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.05),transparent_18%)]" />
              <div className="absolute right-[-4rem] top-[-3rem] h-52 w-52 rounded-full bg-[rgba(255,255,255,0.05)] blur-[95px]" />

              <div className="relative flex h-full flex-col">
                <div className="flex flex-wrap items-start justify-between gap-6">
                  <BrandMark label={text.common.appName} caption={text.auth.kicker} />

                  <LanguageToggle
                    value={language}
                    onChange={setLanguage}
                    label={text.common.language}
                    labels={{
                      tr: text.common.languageTurkish,
                      en: text.common.languageEnglish,
                    }}
                  />
                </div>

                <div className="mt-10 grid flex-1 gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="flex flex-col">
                    <div className="max-w-3xl">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.34em] text-[color:var(--accent)]">
                        {text.auth.kicker}
                      </p>
                      <h1 className="mt-5 text-4xl font-semibold leading-[1.02] tracking-[-0.05em] text-[color:var(--text-primary)] sm:text-5xl xl:text-[4rem]">
                        {text.auth.headline}
                      </h1>
                      <p className="mt-6 max-w-2xl text-base leading-8 text-[color:var(--text-secondary)] sm:text-[1.05rem]">
                        {text.auth.description}
                      </p>
                    </div>

                    <div className="mt-9 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {text.auth.helperItems.map((item, index) => (
                        <div
                          key={item.title}
                          className="rounded-[24px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-elevated)_96%,transparent),color-mix(in_srgb,var(--surface-row)_94%,transparent))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-[16px] bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-sm font-semibold text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]">
                              {index + 1}
                            </div>
                            <p className="text-sm font-semibold text-[color:var(--text-primary)]">
                              {item.title}
                            </p>
                          </div>
                          <p className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">
                            {item.description}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-auto rounded-[30px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-elevated)_98%,transparent),color-mix(in_srgb,var(--surface-row)_94%,transparent))] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
                            {text.auth.helperTitle}
                          </p>
                          <p className="mt-4 max-w-2xl text-sm leading-7 text-[color:var(--text-secondary)] sm:text-base">
                            {text.auth.formNote}
                          </p>
                        </div>
                        <div className="rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[color:var(--text-secondary)]">
                          {text.common.appName}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4">
                    <div className="premium-card-strong rounded-[30px] p-5 transition-all duration-200 ease-out sm:p-6">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
                        {text.auth.helperTitle}
                      </p>
                      <div className="mt-5 space-y-4">
                        {text.auth.helperItems.map((item, index) => (
                          <div
                            key={item.title}
                            className="rounded-[22px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-sm font-semibold text-[color:var(--accent-contrast)]">
                                {index + 1}
                              </div>
                              <p className="text-sm font-semibold text-[color:var(--text-primary)]">
                                {item.title}
                              </p>
                            </div>
                            <p className="mt-3 text-sm leading-6 text-[color:var(--text-secondary)]">
                              {item.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-[30px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_86%,transparent),color-mix(in_srgb,var(--surface-elevated)_90%,transparent))] p-5 transition-all duration-200 ease-out">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
                        {text.common.appName}
                      </p>
                      <p className="mt-3 text-sm leading-7 text-[color:var(--text-secondary)]">
                        {isSignUp ? text.auth.signUpDescription : text.auth.signInDescription}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="relative overflow-hidden rounded-[34px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-panel)_98%,white),color-mix(in_srgb,var(--surface-strong)_96%,transparent))] p-6 shadow-[var(--shadow-large)] sm:p-8 lg:p-9"
            >
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_20%),radial-gradient(circle_at_top_right,rgba(255,255,255,0.08),transparent_24%)]" />
              <div className="absolute right-[-3.5rem] top-[-2rem] h-40 w-40 rounded-full bg-[rgba(125,183,255,0.08)] blur-[80px]" />

              <div className="relative flex h-full flex-col">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.34em] text-[color:var(--text-muted)]">
                      {text.common.appName}
                    </p>
                    <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-[color:var(--text-primary)] sm:text-[2.4rem]">
                      {title}
                    </h2>
                    <p className="mt-3 max-w-lg text-sm leading-7 text-[color:var(--text-secondary)] sm:text-base">
                      {description}
                    </p>
                  </div>

                  <div className="rounded-[18px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_86%,transparent),color-mix(in_srgb,var(--surface-elevated)_84%,transparent))] px-3.5 py-2.5 text-right shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[color:var(--text-muted)]">
                      {isSignUp ? text.auth.signUpTab : text.auth.signInTab}
                    </p>
                  </div>
                </div>

                <div className="mt-8 grid grid-cols-2 gap-2 rounded-[20px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_86%,transparent),color-mix(in_srgb,var(--surface-elevated)_88%,transparent))] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                  <button
                    type="button"
                    onClick={() => setMode('sign-in')}
                    className={`rounded-[14px] px-4 py-3 text-sm font-semibold transition-all duration-200 ease-out ${
                      mode === 'sign-in'
                        ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]'
                        : 'text-[color:var(--text-secondary)]'
                    }`}
                  >
                    {text.auth.signInTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('sign-up')}
                    className={`rounded-[14px] px-4 py-3 text-sm font-semibold transition-all duration-200 ease-out ${
                      mode === 'sign-up'
                        ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]'
                        : 'text-[color:var(--text-secondary)]'
                    }`}
                  >
                    {text.auth.signUpTab}
                  </button>
                </div>

                <form
                  onSubmit={(event) => void handleSubmit(event)}
                  className="mt-8 flex flex-1 flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => void handleGoogleSignIn()}
                        disabled={isBusy}
                        className="auth-google-button secondary-button min-h-14 w-full rounded-[18px] px-5 text-sm transition-all duration-200 ease-out"
                      >
                        <span
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-[0_10px_24px_rgba(15,23,42,0.12)]"
                          aria-hidden="true"
                        >
                          <svg viewBox="0 0 18 18" className="h-4.5 w-4.5">
                            <path
                              fill="#4285F4"
                              d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 01-1.8 2.72v2.26h2.9c1.7-1.56 2.7-3.87 2.7-6.62z"
                            />
                            <path
                              fill="#34A853"
                              d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.83.86-3.06.86-2.35 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 009 18z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M3.96 10.72A5.41 5.41 0 013.68 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 000 9c0 1.45.35 2.82.96 4.05l3-2.33z"
                            />
                            <path
                              fill="#EA4335"
                              d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.91 11.42 0 9 0A9 9 0 00.96 4.95l3 2.33c.7-2.12 2.69-3.7 5.04-3.7z"
                            />
                          </svg>
                        </span>
                        <span>{isGoogleSubmitting ? text.common.loading : googleButtonLabel}</span>
                      </button>

                      <div className="flex items-center gap-3">
                        <span className="h-px flex-1 bg-[color:var(--border-soft)]" />
                        <span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
                          {authDividerLabel}
                        </span>
                        <span className="h-px flex-1 bg-[color:var(--border-soft)]" />
                      </div>
                    </div>

                    {isSignUp ? (
                      <label className="auth-field-shell block rounded-[24px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_72%,transparent),color-mix(in_srgb,var(--surface-elevated)_92%,transparent))] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all duration-200 ease-out">
                        <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                          {text.auth.fullName}
                        </span>
                        <input
                          value={fullName}
                          onChange={(event) => setFullName(event.target.value)}
                          autoComplete="name"
                          className="input-field"
                        />
                      </label>
                    ) : null}

                    <label className="auth-field-shell block rounded-[24px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_72%,transparent),color-mix(in_srgb,var(--surface-elevated)_92%,transparent))] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all duration-200 ease-out">
                      <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                        {text.auth.email}
                      </span>
                      <input
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        type="email"
                        autoComplete="email"
                        className="input-field"
                      />
                    </label>

                    <label className="auth-field-shell block rounded-[24px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_72%,transparent),color-mix(in_srgb,var(--surface-elevated)_92%,transparent))] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all duration-200 ease-out">
                      <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                        {text.auth.password}
                      </span>
                      <input
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        type="password"
                        autoComplete={isSignUp ? 'new-password' : 'current-password'}
                        className="input-field"
                      />
                    </label>
                  </div>

                  <div className="mt-8">
                    <button
                      type="submit"
                      disabled={
                        !email.trim() ||
                        !password ||
                        (isSignUp && !fullName.trim()) ||
                        isBusy
                      }
                      className="primary-button min-h-14 w-full rounded-[20px] px-5 text-sm transition-all duration-200 ease-out"
                    >
                      {isSubmitting
                        ? text.common.loading
                        : isSignUp
                          ? text.auth.signUpAction
                          : text.auth.signInAction}
                    </button>

                    <div className="mt-5 space-y-3">
                      {statusMessage ? (
                        <NoticeBanner message={statusMessage} tone="success" />
                      ) : null}
                      {errorMessage ? (
                        <NoticeBanner message={errorMessage} tone="error" />
                      ) : null}
                    </div>
                  </div>
                </form>
              </div>
            </motion.section>
          </div>
        </div>
      </div>
    </main>
  )
}
