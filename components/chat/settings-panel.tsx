'use client'

import { ChangeEvent, ReactNode, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Language,
  NacomPassAppSurfaceEffect,
  NacomPassFontStyle,
  NacomPassMembership,
  NacomPassPreferences,
  NacomPassProfileBackgroundStyle,
  Profile,
  ThemeMode,
} from '../../lib/app-types'
import { Avatar } from '../ui/avatar'
import { ThemeToggle } from '../ui/theme-toggle'
import { LanguageToggle } from '../ui/language-toggle'
import { NoticeBanner } from '../ui/notice-banner'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'
import { getProfileName } from '../../lib/profile-utils'
import {
  NACOM_PASS_BACKGROUND_OPTIONS,
  NACOM_PASS_EFFECT_OPTIONS,
  NACOM_PASS_FONT_OPTIONS,
  getActiveNacomPassMembership,
  getNacomPassFontClass,
  getNacomPassGlowClass,
  getNacomPassSurfaceClass,
  getNacomPassTierLabel,
  getNacomPassTierRank,
} from '../../lib/nacom-pass'

type NoticeState = { message: string; tone: 'success' | 'error' | 'info' } | null
type SettingsSection = 'profile' | 'appearance' | 'nacomPass' | 'identity' | 'session'

type SettingsPanelProps = {
  isOpen: boolean
  profile: Profile | null
  avatarUrl?: string | null
  language: Language
  theme: ThemeMode
  currentEmail: string | null
  currentPhone: string | null
  notice: NoticeState
  passMembership: NacomPassMembership | null
  passPreferences: NacomPassPreferences | null
  labels: {
    title: string; subtitle: string; profileSection: string; identitySection: string
    appearanceSection: string; displayName: string; username: string; bio: string
    bioPlaceholder: string; avatar: string; avatarHint: string; chooseAvatar: string
    saveProfile: string; profileSaved: string; email: string; phone: string
    updateEmail: string; updatePhone: string; emailHint: string; phoneHint: string
    placeholderEmail: string; placeholderPhone: string; usernameHint: string
    usernameAdjusted: string; currentEmail: string; currentPhone: string; noPhone: string
    uploadingAvatar: string; savingProfile: string; profileIntro: string
    identityIntro: string; close: string; loading: string; save: string; cancel: string
    notSet: string; language: string; languageTurkish: string; languageEnglish: string
    theme: string; dark: string; light: string
  }
  passLabels: {
    title: string; currentStatus: string; inactiveStatus: string; openModal: string
    sectionTitle: string; sectionDescription: string; manage: string
    saveCustomizations: string; fontStyle: string; backgroundStyle: string
    surfaceEffect: string; premiumLocked: string; ultimateLocked: string
    fontOptions: Record<NacomPassFontStyle, string>
    backgroundOptions: Record<NacomPassProfileBackgroundStyle, string>
    effectOptions: Record<NacomPassAppSurfaceEffect, string>
  }
  saving: boolean
  identityLoading: boolean
  uploadLoading: boolean
  passSaving: boolean
  onClose: () => void
  onOpenNacomPass: () => void
  onSaveProfile: (payload: {
    displayName: string; username: string; bio: string; language: Language; theme: ThemeMode
  }) => Promise<void>
  onSavePassPreferences: (payload: {
    fontStyle: NacomPassFontStyle
    backgroundStyle: NacomPassProfileBackgroundStyle
    surfaceEffect: NacomPassAppSurfaceEffect
  }) => Promise<void>
  onUpdateEmail: (email: string) => Promise<void>
  onUpdatePhone: (phone: string) => Promise<void>
  onUploadAvatar: (file: File) => Promise<void>
  onSignOut: () => void
  signOutLabel: string
  signOutDescription: string
  sessionBadge: string
}

export function SettingsPanel(props: SettingsPanelProps) {
  return <AnimatePresence>{props.isOpen ? <SettingsPanelContent {...props} /> : null}</AnimatePresence>
}

function SettingsPanelContent({
  profile, avatarUrl, language, theme, currentEmail, currentPhone, notice, passMembership,
  passPreferences, labels, passLabels, saving, identityLoading, uploadLoading, passSaving,
  onClose, onOpenNacomPass, onSaveProfile, onSavePassPreferences, onUpdateEmail, onUpdatePhone,
  onUploadAvatar, onSignOut, signOutLabel, signOutDescription, sessionBadge,
}: SettingsPanelProps) {
  const [displayName, setDisplayName] = useState(() => profile?.display_name ?? '')
  const [username, setUsername] = useState(() => profile?.username ?? '')
  const [bio, setBio] = useState(() => profile?.bio ?? '')
  const [nextLanguage, setNextLanguage] = useState<Language>(() => language)
  const [nextTheme, setNextTheme] = useState<ThemeMode>(() => theme)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [fontStyle, setFontStyle] = useState<NacomPassFontStyle>(
    () => passPreferences?.font_style ?? 'default'
  )
  const [backgroundStyle, setBackgroundStyle] = useState<NacomPassProfileBackgroundStyle>(
    () => passPreferences?.profile_background_style ?? 'default'
  )
  const [surfaceEffect, setSurfaceEffect] = useState<NacomPassAppSurfaceEffect>(
    () => passPreferences?.app_surface_effect ?? 'default'
  )
  const [activeSection, setActiveSection] = useState<SettingsSection>('profile')
  const sectionRefs = useRef<Record<SettingsSection, HTMLElement | null>>({
    profile: null, appearance: null, nacomPass: null, identity: null, session: null,
  })

  const profileName = useMemo(() => (profile ? getProfileName(profile) : labels.title), [labels.title, profile])
  const activeMembership = getActiveNacomPassMembership(passMembership)
  const activeRank = getNacomPassTierRank(activeMembership?.tier)
  const membershipLabel = activeMembership ? getNacomPassTierLabel(activeMembership.tier, language) : passLabels.inactiveStatus
  const surfaceClass = `${getNacomPassSurfaceClass(passMembership, passPreferences)} ${getNacomPassGlowClass(passMembership, passPreferences)}`.trim()
  const fontClass = getNacomPassFontClass(passMembership, passPreferences)
  const hasProfileChanges = displayName !== (profile?.display_name ?? '') || username !== (profile?.username ?? '') || bio !== (profile?.bio ?? '') || nextLanguage !== language || nextTheme !== theme
  const hasPassChanges = fontStyle !== (passPreferences?.font_style ?? 'default') || backgroundStyle !== (passPreferences?.profile_background_style ?? 'default') || surfaceEffect !== (passPreferences?.app_surface_effect ?? 'default')

  function jumpToSection(section: SettingsSection) {
    setActiveSection(section)
    sectionRefs.current[section]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    await onUploadAvatar(file)
    event.target.value = ''
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-[rgba(4,10,20,0.56)] backdrop-blur-sm">
      <button type="button" onClick={onClose} className="absolute inset-0" aria-label={labels.close} />
      <motion.aside initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="soft-scrollbar absolute inset-y-0 right-0 flex w-full max-w-[660px] flex-col overflow-y-auto border-l border-[color:var(--border-soft)] bg-[color:var(--surface-panel)] p-5 shadow-[var(--shadow-large)] backdrop-blur-2xl sm:p-6">
        <div className="sticky top-0 z-20 -mx-5 -mt-5 mb-5 border-b border-[color:var(--border-soft)] bg-[color:var(--surface-panel)]/95 px-5 pb-4 pt-5 backdrop-blur-2xl sm:-mx-6 sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.34em] text-[color:var(--accent-strong)]">{labels.title}</p>
              <h3 className="mt-3 truncate text-3xl font-semibold tracking-[-0.03em] text-[color:var(--text-primary)]">{profileName}</h3>
              <p className="mt-3 max-w-xl text-sm leading-7 text-[color:var(--text-secondary)]">{labels.subtitle}</p>
            </div>
            <button type="button" onClick={onClose} className="secondary-button min-h-11 rounded-[16px] px-4 text-sm">{labels.close}</button>
          </div>
          <div className={`mt-5 rounded-[24px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-elevated)_96%,transparent),color-mix(in_srgb,var(--surface-row)_92%,transparent))] p-4 ${surfaceClass}`}>
            <div className="flex items-center gap-4">
              <Avatar name={profileName} src={avatarUrl} size="xl" />
              <div className="min-w-0 flex-1">
                <NacomPassIdentity name={profileName} membership={passMembership} language={language} size="lg" showTier className={`max-w-full ${fontClass}`} />
                <p className="mt-1 truncate text-xs text-[color:var(--text-secondary)]">{profile ? `@${profile.username}` : labels.notSet}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">{sessionBadge}</p>
                  <p className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">{membershipLabel}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {[
              { id: 'profile', label: labels.profileSection },
              { id: 'appearance', label: labels.appearanceSection },
              { id: 'nacomPass', label: passLabels.sectionTitle },
              { id: 'identity', label: labels.identitySection },
              { id: 'session', label: sessionBadge },
            ].map((section) => (
              <button key={section.id} type="button" onClick={() => jumpToSection(section.id as SettingsSection)} className={`rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.16em] transition ${activeSection === section.id ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]' : 'border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-secondary)]'}`}>{section.label}</button>
            ))}
          </div>
        </div>
        <div className="space-y-5">
          {notice ? <NoticeBanner message={notice.message} tone={notice.tone} /> : null}

          <SectionCard sectionRef={(el) => (sectionRefs.current.profile = el)} eyebrow={labels.profileSection} title={profileName} description={labels.profileIntro}>
            <div className="mt-5 grid gap-5">
              <InfoCard title={labels.avatar} description={labels.avatarHint}>
                <label className="secondary-button inline-flex min-h-11 cursor-pointer rounded-[16px] px-4 text-sm">
                  {uploadLoading ? labels.uploadingAvatar : labels.chooseAvatar}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => void handleAvatarChange(event)} disabled={uploadLoading} className="hidden" />
                </label>
              </InfoCard>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputCard label={labels.displayName}><input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="input-field" /></InputCard>
                <InputCard label={labels.username} hint={labels.usernameHint}><input value={username} onChange={(event) => setUsername(event.target.value)} className="input-field" /></InputCard>
              </div>
              <InputCard label={labels.bio}><textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={5} placeholder={labels.bioPlaceholder} className="textarea-field resize-none text-sm leading-6" /></InputCard>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setDisplayName(profile?.display_name ?? ''); setUsername(profile?.username ?? ''); setBio(profile?.bio ?? ''); setNextLanguage(language); setNextTheme(theme) }} disabled={!hasProfileChanges || saving} className="secondary-button min-h-11 rounded-[16px] px-4 text-sm">{labels.cancel}</button>
                <button type="button" onClick={() => void onSaveProfile({ displayName, username, bio, language: nextLanguage, theme: nextTheme })} disabled={!hasProfileChanges || saving} className="primary-button min-h-11 rounded-[16px] px-4 text-sm">{saving ? labels.savingProfile : labels.saveProfile}</button>
              </div>
            </div>
          </SectionCard>

          <SectionCard sectionRef={(el) => (sectionRefs.current.appearance = el)} eyebrow={labels.appearanceSection} title={labels.appearanceSection} description={`${labels.language} / ${labels.theme}`}>
            <div className="mt-5 grid gap-4">
              <InputCard><LanguageToggle value={nextLanguage} onChange={setNextLanguage} label={labels.language} labels={{ tr: labels.languageTurkish, en: labels.languageEnglish }} /></InputCard>
              <InputCard><ThemeToggle value={nextTheme} onChange={setNextTheme} labels={{ theme: labels.theme, dark: labels.dark, light: labels.light }} /></InputCard>
            </div>
          </SectionCard>

          <SectionCard sectionRef={(el) => (sectionRefs.current.nacomPass = el)} eyebrow={passLabels.sectionTitle} title={passLabels.sectionTitle} description={passLabels.sectionDescription} className={surfaceClass}>
            <div className="mt-5 grid gap-4">
              <InfoCard title={passLabels.currentStatus} description={membershipLabel}>
                <button type="button" onClick={onOpenNacomPass} className="secondary-button min-h-11 rounded-[16px] px-4 text-sm">{passLabels.openModal}</button>
              </InfoCard>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputCard label={passLabels.fontStyle} hint={activeRank < 2 ? passLabels.premiumLocked : membershipLabel}>
                  <select value={fontStyle} onChange={(event) => setFontStyle(event.target.value as NacomPassFontStyle)} disabled={activeRank < 2} className="input-field">
                    {NACOM_PASS_FONT_OPTIONS.map((option) => <option key={option} value={option}>{passLabels.fontOptions[option]}</option>)}
                  </select>
                </InputCard>
                <InputCard label={passLabels.backgroundStyle} hint={activeRank < 2 ? passLabels.premiumLocked : activeRank < 3 ? passLabels.ultimateLocked : membershipLabel}>
                  <select value={backgroundStyle} onChange={(event) => setBackgroundStyle(event.target.value as NacomPassProfileBackgroundStyle)} disabled={activeRank < 2} className="input-field">
                    {NACOM_PASS_BACKGROUND_OPTIONS.filter((option) => activeRank >= 3 || option !== 'rainbow').map((option) => <option key={option} value={option}>{passLabels.backgroundOptions[option]}</option>)}
                  </select>
                </InputCard>
              </div>
              <InputCard label={passLabels.surfaceEffect} hint={activeRank < 3 ? passLabels.ultimateLocked : membershipLabel}>
                <select value={surfaceEffect} onChange={(event) => setSurfaceEffect(event.target.value as NacomPassAppSurfaceEffect)} disabled={activeRank < 3} className="input-field">
                  {NACOM_PASS_EFFECT_OPTIONS.map((option) => <option key={option} value={option}>{passLabels.effectOptions[option]}</option>)}
                </select>
                <button type="button" onClick={() => void onSavePassPreferences({ fontStyle, backgroundStyle, surfaceEffect })} disabled={!hasPassChanges || activeRank < 2 || passSaving} className="primary-button mt-4 min-h-11 rounded-[16px] px-4 text-sm">{passSaving ? labels.loading : passLabels.saveCustomizations}</button>
              </InputCard>
            </div>
          </SectionCard>

          <SectionCard sectionRef={(el) => (sectionRefs.current.identity = el)} eyebrow={labels.identitySection} title={labels.identitySection} description={labels.identityIntro}>
            <div className="mt-5 grid gap-4">
              <InputCard label={labels.email} hint={labels.emailHint}>
                <p className="mb-3 text-sm font-semibold text-[color:var(--text-primary)]">{labels.currentEmail}: {currentEmail || labels.notSet}</p>
                <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder={labels.placeholderEmail} className="input-field" />
                <button type="button" onClick={() => void onUpdateEmail(email.trim())} disabled={!email.trim() || identityLoading} className="secondary-button mt-4 min-h-11 rounded-[16px] px-4 text-sm">{identityLoading ? labels.loading : labels.updateEmail}</button>
              </InputCard>
              <InputCard label={labels.phone} hint={labels.phoneHint}>
                <p className="mb-3 text-sm font-semibold text-[color:var(--text-primary)]">{labels.currentPhone}: {currentPhone || labels.noPhone}</p>
                <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={labels.placeholderPhone} className="input-field" />
                <button type="button" onClick={() => void onUpdatePhone(phone.trim())} disabled={!phone.trim() || identityLoading} className="secondary-button mt-4 min-h-11 rounded-[16px] px-4 text-sm">{identityLoading ? labels.loading : labels.updatePhone}</button>
              </InputCard>
            </div>
          </SectionCard>

          <SectionCard sectionRef={(el) => (sectionRefs.current.session = el)} eyebrow={sessionBadge} title={signOutLabel} description={signOutDescription}>
            <button type="button" onClick={onSignOut} className="secondary-button min-h-11 rounded-[16px] px-4 text-sm">{signOutLabel}</button>
          </SectionCard>
        </div>
      </motion.aside>
    </motion.div>
  )
}

function SectionCard({
  children, eyebrow, title, description, sectionRef, className = '',
}: {
  children: ReactNode
  eyebrow: string
  title: string
  description: string
  sectionRef: (element: HTMLElement | null) => void
  className?: string
}) {
  return (
    <section ref={sectionRef} className={`premium-card rounded-[30px] p-5 sm:p-6 ${className}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">{eyebrow}</p>
      <h4 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-[color:var(--text-primary)]">{title}</h4>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-secondary)]">{description}</p>
      {children}
    </section>
  )
}

function InputCard({
  children, label, hint,
}: {
  children: ReactNode
  label?: string
  hint?: string
}) {
  return (
    <div className="rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
      {label ? <span className="mb-2 block text-sm font-medium text-[color:var(--text-secondary)]">{label}</span> : null}
      {children}
      {hint ? <p className="mt-2 text-xs leading-6 text-[color:var(--text-muted)]">{hint}</p> : null}
    </div>
  )
}

function InfoCard({
  title, description, children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="rounded-[24px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[color:var(--text-primary)]">{title}</p>
          <p className="mt-2 max-w-lg text-sm leading-6 text-[color:var(--text-secondary)]">{description}</p>
        </div>
        {children}
      </div>
    </div>
  )
}
