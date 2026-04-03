'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Language,
  NacomPassAppSurfaceEffect,
  NacomPassFontStyle,
  NacomPassMembership,
  NacomPassPreferences,
  NacomPassProfileBackgroundStyle,
  NacomPassTier,
} from '../../lib/app-types'
import { BrandMark } from '../ui/brand-mark'
import {
  NACOM_PASS_BACKGROUND_OPTIONS,
  NACOM_PASS_EFFECT_OPTIONS,
  NACOM_PASS_FONT_OPTIONS,
  getActiveNacomPassMembership,
  getNacomPassAppGlowClass,
  getNacomPassAppThemeClass,
  getNacomPassTierLabel,
  getNacomPassTierRank,
} from '../../lib/nacom-pass'

type NacomPassModalProps = {
  isOpen: boolean
  language: Language
  currentMembership: NacomPassMembership | null
  currentPreferences: NacomPassPreferences | null
  redeeming: boolean
  savingPreferences: boolean
  labels: {
    title: string
    subtitle: string
    currentStatus: string
    inactiveStatus: string
    codeLabel: string
    codePlaceholder: string
    redeem: string
    redeeming: string
    close: string
    tiersTitle: string
    openModal: string
    sectionTitle: string
    sectionDescription: string
    manage: string
    saveCustomizations: string
    fontStyle: string
    backgroundStyle: string
    surfaceEffect: string
    premiumLocked: string
    ultimateLocked: string
    tierHighlights: {
      plus: readonly string[]
      premium: readonly string[]
      ultimate: readonly string[]
    }
    fontOptions: Record<NacomPassFontStyle, string>
    backgroundOptions: Record<NacomPassProfileBackgroundStyle, string>
    effectOptions: Record<NacomPassAppSurfaceEffect, string>
  }
  onClose: () => void
  onRedeemCode: (code: string) => Promise<void>
  onSavePreferences: (payload: {
    fontStyle: NacomPassFontStyle
    backgroundStyle: NacomPassProfileBackgroundStyle
    surfaceEffect: NacomPassAppSurfaceEffect
  }) => Promise<void>
}

const tierOrder: NacomPassTier[] = ['plus', 'premium', 'ultimate']

export function NacomPassModal({
  isOpen,
  language,
  currentMembership,
  currentPreferences,
  redeeming,
  savingPreferences,
  labels,
  onClose,
  onRedeemCode,
  onSavePreferences,
}: NacomPassModalProps) {
  const [code, setCode] = useState('')
  const [fontStyle, setFontStyle] = useState<NacomPassFontStyle>(
    () => currentPreferences?.font_style ?? 'default'
  )
  const [backgroundStyle, setBackgroundStyle] = useState<NacomPassProfileBackgroundStyle>(
    () => currentPreferences?.profile_background_style ?? 'default'
  )
  const [surfaceEffect, setSurfaceEffect] = useState<NacomPassAppSurfaceEffect>(
    () => currentPreferences?.app_surface_effect ?? 'default'
  )

  const activeMembership = getActiveNacomPassMembership(currentMembership)
  const activeRank = getNacomPassTierRank(activeMembership?.tier)
  const membershipLabel = activeMembership
    ? getNacomPassTierLabel(activeMembership.tier, language)
    : labels.inactiveStatus
  const appThemeClass = getNacomPassAppThemeClass(currentMembership, currentPreferences)
  const appGlowClass = getNacomPassAppGlowClass(currentMembership, currentPreferences)
  const hasPreferenceChanges =
    fontStyle !== (currentPreferences?.font_style ?? 'default') ||
    backgroundStyle !== (currentPreferences?.profile_background_style ?? 'default') ||
    surfaceEffect !== (currentPreferences?.app_surface_effect ?? 'default')
  const membershipManageTitle = language === 'tr' ? 'Üyelik yönetimi' : 'Membership management'
  const membershipManageDescription =
    language === 'tr'
      ? 'Plan detaylarını görüntüle, avantajlarını incele ve üyelik işlemleri için hazırlanan alanları kullan.'
      : 'Review your plan details, benefits, and the membership actions prepared for this area.'
  const cancelMembershipLabel = language === 'tr' ? 'Üyeliği iptal et' : 'Cancel membership'
  const cancelMembershipHint =
    language === 'tr'
      ? 'Bu alan şimdilik hazır durumda. İptal akışı daha sonra bağlanabilir.'
      : 'This area is prepared for later. Cancellation flow can be connected in a future step.'

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] bg-[rgba(3,8,18,0.82)] backdrop-blur-[18px]"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute inset-0"
            aria-label={labels.close}
          />

          <div className="absolute inset-0 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6 xl:px-7 xl:py-7">
            <motion.section
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.99 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className={`nacom-pass-modal-shell relative mx-auto w-full max-w-[1380px] overflow-hidden rounded-[38px] ${appThemeClass} ${appGlowClass}`.trim()}
            >
              <div className="nacom-pass-modal-inner">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <BrandMark label="Nacom Pass" caption={labels.currentStatus} />
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="secondary-button min-h-11 rounded-[18px] px-4 text-sm"
                  >
                    {labels.close}
                  </button>
                </div>

                <div className="nacom-pass-modal-top-grid mt-7">
                  <div className="nacom-pass-modal-hero rounded-[32px] p-6 sm:p-7 xl:p-8">
                    <div className="flex flex-wrap gap-2">
                      {tierOrder.map((tier) => (
                        <span key={`hero-${tier}`} className="nacom-pass-modal-pill">
                          {getNacomPassTierLabel(tier, language)}
                        </span>
                      ))}
                    </div>

                    <h2 className="mt-6 text-[2.6rem] font-semibold tracking-[-0.05em] text-[color:var(--text-primary)] sm:text-[3.25rem] xl:text-[3.8rem]">
                      {labels.title}
                    </h2>
                    <p className="mt-4 max-w-3xl text-base leading-8 text-[color:var(--text-secondary)] sm:text-[1.02rem] xl:max-w-[46rem]">
                      {labels.subtitle}
                    </p>
                  </div>

                  <div className="nacom-pass-modal-side-stack">
                    <div className="nacom-pass-status-panel rounded-[30px] p-6 sm:p-7">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
                        {labels.currentStatus}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <span className="nacom-pass-tier-chip">{membershipLabel}</span>
                        {activeMembership ? (
                          <span className="nacom-pass-verified inline-flex h-6 w-6 items-center justify-center rounded-full">
                            <svg
                              viewBox="0 0 16 16"
                              className="h-3.5 w-3.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                            >
                              <path
                                d="M4 8.3l2.35 2.35L12.1 4.9"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="nacom-pass-modal-panel rounded-[30px] p-6 sm:p-7">
                      <label className="block">
                        <span className="mb-3 block text-sm font-medium text-[color:var(--text-secondary)]">
                          {labels.codeLabel}
                        </span>
                        <div className="flex flex-col gap-3">
                          <input
                            value={code}
                            onChange={(event) => setCode(event.target.value.toUpperCase())}
                            placeholder={labels.codePlaceholder}
                            className="input-field min-h-[3.5rem] flex-1 uppercase tracking-[0.12em]"
                          />
                          <button
                            type="button"
                            onClick={() => void onRedeemCode(code.trim())}
                            disabled={!code.trim() || redeeming}
                            className="primary-button min-h-[3.5rem] rounded-[18px] px-5 text-sm"
                          >
                            {redeeming ? labels.redeeming : labels.redeem}
                          </button>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                  <div className="nacom-pass-modal-panel rounded-[30px] p-6 sm:p-7">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
                      {membershipManageTitle}
                    </p>
                    <p className="mt-4 text-sm leading-7 text-[color:var(--text-secondary)]">
                      {membershipManageDescription}
                    </p>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div className="rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                          {labels.currentStatus}
                        </p>
                        <p className="mt-3 text-base font-semibold text-[color:var(--text-primary)]">
                          {activeMembership ? labels.currentStatus : labels.inactiveStatus}
                        </p>
                      </div>
                      <div className="rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                          {language === 'tr' ? 'Kademe' : 'Tier'}
                        </p>
                        <p className="mt-3 text-base font-semibold text-[color:var(--text-primary)]">
                          {membershipLabel}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled
                        className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                      >
                        {labels.manage}
                      </button>
                      <button
                        type="button"
                        disabled
                        className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                      >
                        {cancelMembershipLabel}
                      </button>
                    </div>

                    <p className="mt-4 rounded-[18px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-4 py-3 text-xs leading-6 text-[color:var(--text-muted)]">
                      {cancelMembershipHint}
                    </p>
                  </div>

                  <div className="nacom-pass-modal-panel rounded-[30px] p-6 sm:p-7">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
                      {labels.sectionTitle}
                    </p>
                    <h3 className="mt-4 text-[1.5rem] font-semibold tracking-[-0.03em] text-[color:var(--text-primary)]">
                      {labels.sectionDescription}
                    </h3>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div className="rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                        <span className="mb-3 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                          {labels.fontStyle}
                        </span>
                        <select
                          value={fontStyle}
                          onChange={(event) =>
                            setFontStyle(event.target.value as NacomPassFontStyle)
                          }
                          disabled={activeRank < 2}
                          className="input-field"
                        >
                          {NACOM_PASS_FONT_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {labels.fontOptions[option]}
                            </option>
                          ))}
                        </select>
                        <p className="mt-2 text-xs leading-6 text-[color:var(--text-muted)]">
                          {activeRank < 2 ? labels.premiumLocked : membershipLabel}
                        </p>
                      </div>

                      <div className="rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                        <span className="mb-3 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                          {labels.backgroundStyle}
                        </span>
                        <select
                          value={backgroundStyle}
                          onChange={(event) =>
                            setBackgroundStyle(event.target.value as NacomPassProfileBackgroundStyle)
                          }
                          disabled={activeRank < 2}
                          className="input-field"
                        >
                          {NACOM_PASS_BACKGROUND_OPTIONS.filter(
                            (option) => activeRank >= 3 || option !== 'rainbow'
                          ).map((option) => (
                            <option key={option} value={option}>
                              {labels.backgroundOptions[option]}
                            </option>
                          ))}
                        </select>
                        <p className="mt-2 text-xs leading-6 text-[color:var(--text-muted)]">
                          {activeRank < 2
                            ? labels.premiumLocked
                            : activeRank < 3
                              ? labels.ultimateLocked
                              : membershipLabel}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                      <span className="mb-3 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                        {labels.surfaceEffect}
                      </span>
                      <select
                        value={surfaceEffect}
                        onChange={(event) =>
                          setSurfaceEffect(event.target.value as NacomPassAppSurfaceEffect)
                        }
                        disabled={activeRank < 3}
                        className="input-field"
                      >
                        {NACOM_PASS_EFFECT_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {labels.effectOptions[option]}
                          </option>
                        ))}
                      </select>
                      <p className="mt-2 text-xs leading-6 text-[color:var(--text-muted)]">
                        {activeRank < 3 ? labels.ultimateLocked : membershipLabel}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void onSavePreferences({
                            fontStyle,
                            backgroundStyle,
                            surfaceEffect,
                          })
                        }
                        disabled={!hasPreferenceChanges || activeRank < 2 || savingPreferences}
                        className="primary-button mt-4 min-h-11 rounded-[16px] px-4 text-sm"
                      >
                        {savingPreferences
                          ? language === 'tr'
                            ? 'Kaydediliyor...'
                            : 'Saving...'
                          : labels.saveCustomizations}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-8">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
                    {labels.tiersTitle}
                  </p>

                  <div className="nacom-pass-modal-tier-grid mt-5">
                    {tierOrder.map((tier) => {
                      const isActive = activeMembership?.tier === tier

                      return (
                        <article
                          key={tier}
                          className={`nacom-pass-modal-tier-card rounded-[30px] border p-6 sm:p-7 ${
                            tier === 'ultimate'
                              ? 'nacom-pass-tier-card-ultimate'
                              : tier === 'premium'
                                ? 'nacom-pass-tier-card-premium'
                                : 'nacom-pass-tier-card-plus'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[color:var(--text-muted)]">
                                Nacom Pass
                              </p>
                              <h3 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[color:var(--text-primary)]">
                                {getNacomPassTierLabel(tier, language)}
                              </h3>
                            </div>

                            {isActive ? (
                              <span className="nacom-pass-tier-chip">{labels.currentStatus}</span>
                            ) : null}
                          </div>

                          <div className="mt-6 space-y-3">
                            {labels.tierHighlights[tier].map((item) => (
                              <div key={`${tier}-${item}`} className="nacom-pass-modal-benefit">
                                <span className="mt-1 inline-flex h-2 w-2 shrink-0 rounded-full bg-[color:var(--accent)]" />
                                <p className="text-sm leading-6 text-[color:var(--text-secondary)]">
                                  {item}
                                </p>
                              </div>
                            ))}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </div>
              </div>
            </motion.section>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
