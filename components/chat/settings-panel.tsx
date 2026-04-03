'use client'

import { ChangeEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Language,
  NacomPassMembership,
  NacomPassPreferences,
  Profile,
  ThemeMode,
} from '../../lib/app-types'
import { Avatar } from '../ui/avatar'
import { ThemeToggle } from '../ui/theme-toggle'
import { LanguageToggle } from '../ui/language-toggle'
import { NoticeBanner } from '../ui/notice-banner'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'
import { BrandMark } from '../ui/brand-mark'
import { getProfileName } from '../../lib/profile-utils'
import {
  getActiveNacomPassMembership,
  getNacomPassFontClass,
  getNacomPassGlowClass,
  getNacomPassSurfaceClass,
  getNacomPassTierLabel,
} from '../../lib/nacom-pass'

type NoticeState = { message: string; tone: 'success' | 'error' | 'info' } | null
type SettingsSection = 'profile' | 'appearance' | 'identity' | 'session'

type SettingsPanelProps = {
  isOpen: boolean
  initialSection?: SettingsSection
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
    title: string
    subtitle: string
    profileSection: string
    identitySection: string
    appearanceSection: string
    displayName: string
    username: string
    bio: string
    bioPlaceholder: string
    avatar: string
    avatarHint: string
    chooseAvatar: string
    saveProfile: string
    profileSaved: string
    email: string
    phone: string
    updateEmail: string
    updatePhone: string
    emailHint: string
    phoneHint: string
    placeholderEmail: string
    placeholderPhone: string
    usernameHint: string
    usernameAdjusted: string
    currentEmail: string
    currentPhone: string
    noPhone: string
    uploadingAvatar: string
    savingProfile: string
    profileIntro: string
    identityIntro: string
    close: string
    loading: string
    save: string
    cancel: string
    notSet: string
    language: string
    languageTurkish: string
    languageEnglish: string
    theme: string
    dark: string
    light: string
  }
  passLabels: {
    currentStatus: string
    inactiveStatus: string
    openModal: string
    sectionTitle: string
    manage: string
  }
  saving: boolean
  identityLoading: boolean
  uploadLoading: boolean
  canManageLockedChats: boolean
  lockedChatPasswordConfigured: boolean
  lockedChatPasswordSaving: boolean
  lockedChatsAvailabilityState: 'available' | 'grace' | 'expired'
  onClose: () => void
  onOpenNacomPass: () => void
  onSaveLockedChatPassword: (payload: {
    currentPassword: string
    newPassword: string
    confirmPassword: string
  }) => Promise<void>
  onSaveProfile: (payload: {
    displayName: string
    username: string
    bio: string
    language: Language
    theme: ThemeMode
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
  return (
    <AnimatePresence>
      {props.isOpen ? <SettingsPanelContent {...props} /> : null}
    </AnimatePresence>
  )
}

function SettingsPanelContent({
  initialSection = 'profile',
  profile,
  avatarUrl,
  language,
  theme,
  currentEmail,
  currentPhone,
  notice,
  passMembership,
  passPreferences,
  labels,
  passLabels,
  saving,
  identityLoading,
  uploadLoading,
  canManageLockedChats,
  lockedChatPasswordConfigured,
  lockedChatPasswordSaving,
  lockedChatsAvailabilityState,
  onClose,
  onOpenNacomPass,
  onSaveLockedChatPassword,
  onSaveProfile,
  onUpdateEmail,
  onUpdatePhone,
  onUploadAvatar,
  onSignOut,
  signOutLabel,
  signOutDescription,
  sessionBadge,
}: SettingsPanelProps) {
  const [displayName, setDisplayName] = useState(() => profile?.display_name ?? '')
  const [username, setUsername] = useState(() => profile?.username ?? '')
  const [bio, setBio] = useState(() => profile?.bio ?? '')
  const [nextLanguage, setNextLanguage] = useState<Language>(() => language)
  const [nextTheme, setNextTheme] = useState<ThemeMode>(() => theme)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [lockCurrentPassword, setLockCurrentPassword] = useState('')
  const [lockNewPassword, setLockNewPassword] = useState('')
  const [lockConfirmPassword, setLockConfirmPassword] = useState('')
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection)
  const sectionRefs = useRef<Record<SettingsSection, HTMLElement | null>>({
    profile: null,
    appearance: null,
    identity: null,
    session: null,
  })

  const profileName = useMemo(
    () => (profile ? getProfileName(profile) : labels.title),
    [labels.title, profile]
  )
  const activeMembership = getActiveNacomPassMembership(passMembership)
  const membershipLabel = activeMembership
    ? getNacomPassTierLabel(activeMembership.tier, language)
    : passLabels.inactiveStatus
  const membershipStatusLabel = activeMembership
    ? passLabels.currentStatus
    : passLabels.inactiveStatus
  const membershipStatusDescription =
    language === 'tr'
      ? activeMembership
        ? 'Üyeliğin aktif ve premium görünüm tercihlerin kullanıma hazır.'
        : 'Şu anda aktif bir Nacom Pass üyeliğin bulunmuyor.'
      : activeMembership
        ? 'Your membership is active and your premium appearance options are ready.'
        : 'You do not have an active Nacom Pass membership right now.'
  const membershipTierTitle = language === 'tr' ? 'Üyelik kademesi' : 'Membership tier'
  const membershipTierDescription =
    language === 'tr'
      ? activeMembership
        ? 'Mevcut planın bu hesabın premium yüzeylerini belirliyor.'
        : 'Pass etkinleştiğinde plan seviyen burada görünür.'
      : activeMembership
        ? 'Your current plan defines the premium surfaces for this account.'
        : 'Your tier will appear here once Nacom Pass is active.'
  const membershipManageTitle = language === 'tr' ? 'Üyelik yönetimi' : 'Membership management'
  const membershipManageDescription =
    language === 'tr'
      ? 'Nacom Pass artık uygulama menüsünde ayrı bir merkezden yönetiliyor.'
      : 'Nacom Pass is now managed from a separate destination in the app menu.'
  const lockedChatsTitle = language === 'tr' ? 'Kilitli sohbet erişimi' : 'Locked chats access'
  const lockedChatsDescription =
    language === 'tr'
      ? 'Bu parola yalnızca uygulama içindeki kilitli sohbet alanını açar. Google girişinin veya hesap şifrenin yerine geçmez.'
      : 'This password only unlocks the locked chats area inside the app. It does not replace your Google sign-in or account password.'
  const lockedChatsStatusLabel = lockedChatPasswordConfigured
    ? language === 'tr'
      ? 'Parola ayarlı'
      : 'Password set'
    : language === 'tr'
      ? 'Parola ayarlı değil'
      : 'Password not set'
  const lockedChatsStatusDescription =
    lockedChatsAvailabilityState === 'grace'
      ? language === 'tr'
        ? 'Üyeliğin yeniden etkinleşene kadar kilitli sohbet erişimi beklemede kalır.'
        : 'Locked chats access stays paused until your membership is active again.'
      : lockedChatsAvailabilityState === 'expired'
        ? language === 'tr'
          ? 'Kilitli sohbet koruması için önce karar vermen gereken bir çözüm bekliyor.'
          : 'A resolution is required before locked chats protection can continue.'
        : lockedChatPasswordConfigured
          ? language === 'tr'
            ? 'Ortak uygulama parolan bu hesapta hazır. Kilitli alanı bu oturum için açmakta kullanılır.'
            : 'Your shared app password is ready on this account and is used to unlock the locked area for this session.'
          : language === 'tr'
            ? 'Premium veya Ultimate üyelikte kilitli sohbet alanı için ortak parola belirleyebilirsin.'
            : 'With Premium or Ultimate, you can set a shared password for the locked chats area.'
  const lockedChatsCurrentPasswordLabel =
    language === 'tr' ? 'Mevcut ortak parola' : 'Current shared password'
  const lockedChatsNewPasswordLabel =
    language === 'tr' ? 'Yeni ortak parola' : 'New shared password'
  const lockedChatsConfirmPasswordLabel =
    language === 'tr' ? 'Yeni parolayı tekrar gir' : 'Confirm new password'
  const lockedChatsSaveLabel =
    language === 'tr' ? 'Kilitli sohbet parolasını kaydet' : 'Save locked chats password'
  const lockedChatsManageLabel =
    language === 'tr' ? 'Nacom Pass ile bu alanı aç' : 'Unlock this area with Nacom Pass'
  const lockedChatsGraceBadge =
    language === 'tr' ? 'Geçiş süreci aktif' : 'Grace period active'
  const lockedChatsExpiredBadge =
    language === 'tr' ? 'Çözüm bekleniyor' : 'Resolution required'
  const surfaceClass = `${getNacomPassSurfaceClass(passMembership, passPreferences)} ${getNacomPassGlowClass(passMembership, passPreferences)}`.trim()
  const fontClass = getNacomPassFontClass(passMembership, passPreferences)
  const hasProfileChanges =
    displayName !== (profile?.display_name ?? '') ||
    username !== (profile?.username ?? '') ||
    bio !== (profile?.bio ?? '') ||
    nextLanguage !== language ||
    nextTheme !== theme

  useEffect(() => {
    setActiveSection(initialSection)
  }, [initialSection])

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
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-[rgba(4,10,20,0.56)] backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0"
        aria-label={labels.close}
      />
      <motion.aside
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 40 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="soft-scrollbar absolute inset-0 flex w-full flex-col overflow-y-auto bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-panel)_98%,black),color-mix(in_srgb,var(--surface-strong)_96%,black))] p-3 shadow-[var(--shadow-large)] backdrop-blur-2xl sm:right-0 sm:left-auto sm:max-w-[760px] sm:border-l sm:border-[color:var(--border-soft)] sm:p-5"
      >
        <div className="mb-5 rounded-[32px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-elevated)_96%,transparent),color-mix(in_srgb,var(--surface-panel)_92%,transparent))] p-4 shadow-[var(--shadow-soft)] sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <BrandMark label="NACOM VMSG" caption={labels.title} compact />
              <h3 className="mt-5 truncate text-[2rem] font-semibold tracking-[-0.04em] text-[color:var(--text-primary)] sm:text-[2.35rem]">
                {profileName}
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-7 text-[color:var(--text-secondary)]">
                {labels.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="secondary-button min-h-11 rounded-[18px] px-4 text-sm"
            >
              {labels.close}
            </button>
          </div>
          <div
            className={`mt-5 overflow-hidden rounded-[28px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-elevated)_98%,transparent),color-mix(in_srgb,var(--surface-row)_92%,transparent))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] ${surfaceClass}`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar name={profileName} src={avatarUrl} size="xl" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
                  {labels.profileSection}
                </p>
                <NacomPassIdentity
                  name={profileName}
                  membership={passMembership}
                  language={language}
                  size="lg"
                  showTier
                  className={`mt-3 max-w-full ${fontClass}`}
                />
                <p className="mt-2 truncate text-xs text-[color:var(--text-secondary)]">
                  {profile ? `@${profile.username}` : labels.notSet}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <p className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
                    {sessionBadge}
                  </p>
                  <p className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
                    {membershipLabel}
                  </p>
                </div>
              </div>
              <div className="grid gap-2 self-stretch sm:min-w-[170px]">
                <div className="rounded-[20px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                    {labels.language}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-[color:var(--text-primary)]">
                    {nextLanguage === 'tr' ? labels.languageTurkish : labels.languageEnglish}
                  </p>
                </div>
                <div className="rounded-[20px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
                    {labels.theme}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-[color:var(--text-primary)]">
                    {nextTheme === 'dark' ? labels.dark : labels.light}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto rounded-full border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_82%,transparent),color-mix(in_srgb,var(--surface-elevated)_82%,transparent))] p-1.5 pb-1">
            {[
              { id: 'profile', label: labels.profileSection },
              { id: 'appearance', label: labels.appearanceSection },
              { id: 'identity', label: labels.identitySection },
              { id: 'session', label: sessionBadge },
            ].map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => jumpToSection(section.id as SettingsSection)}
                className={`rounded-full px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.16em] transition-all duration-200 ease-out ${
                  activeSection === section.id
                    ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)] ring-1 ring-[color:var(--border-strong)]'
                    : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-elevated)] hover:text-[color:var(--text-primary)]'
                }`}
              >
                {section.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-5">
          {notice ? <NoticeBanner message={notice.message} tone={notice.tone} /> : null}

          <SectionCard
            sectionRef={(el) => (sectionRefs.current.profile = el)}
            eyebrow={labels.profileSection}
            title={profileName}
            description={labels.profileIntro}
            isActive={activeSection === 'profile'}
          >
            <div className="mt-5 grid gap-5">
              <InfoCard title={labels.avatar} description={labels.avatarHint}>
                <label className="secondary-button inline-flex min-h-11 cursor-pointer rounded-[16px] px-4 text-sm">
                  {uploadLoading ? labels.uploadingAvatar : labels.chooseAvatar}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(event) => void handleAvatarChange(event)}
                    disabled={uploadLoading}
                    className="hidden"
                  />
                </label>
              </InfoCard>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputCard label={labels.displayName}>
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="input-field"
                  />
                </InputCard>
                <InputCard label={labels.username} hint={labels.usernameHint}>
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className="input-field"
                  />
                </InputCard>
              </div>
              <InputCard label={labels.bio}>
                <textarea
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  rows={5}
                  placeholder={labels.bioPlaceholder}
                  className="textarea-field resize-none text-sm leading-6"
                />
              </InputCard>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDisplayName(profile?.display_name ?? '')
                    setUsername(profile?.username ?? '')
                    setBio(profile?.bio ?? '')
                    setNextLanguage(language)
                    setNextTheme(theme)
                  }}
                  disabled={!hasProfileChanges || saving}
                  className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {labels.cancel}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onSaveProfile({
                      displayName,
                      username,
                      bio,
                      language: nextLanguage,
                      theme: nextTheme,
                    })
                  }
                  disabled={!hasProfileChanges || saving}
                  className="primary-button min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {saving ? labels.savingProfile : labels.saveProfile}
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            sectionRef={(el) => (sectionRefs.current.appearance = el)}
            eyebrow={labels.appearanceSection}
            title={labels.appearanceSection}
            description={`${labels.language} / ${labels.theme}`}
            isActive={activeSection === 'appearance'}
          >
            <div className="mt-5 grid gap-4">
              <InputCard>
                <LanguageToggle
                  value={nextLanguage}
                  onChange={setNextLanguage}
                  label={labels.language}
                  labels={{ tr: labels.languageTurkish, en: labels.languageEnglish }}
                />
              </InputCard>
              <InputCard>
                <ThemeToggle
                  value={nextTheme}
                  onChange={setNextTheme}
                  labels={{ theme: labels.theme, dark: labels.dark, light: labels.light }}
                />
              </InputCard>
            </div>
          </SectionCard>

          <SectionCard
            sectionRef={() => {}}
            eyebrow={passLabels.sectionTitle}
            title={passLabels.sectionTitle}
            description={
              language === 'tr'
                ? 'Nacom Pass artık uygulama menüsünde ayrı bir hedef olarak yönetilir.'
                : 'Nacom Pass is managed as a separate destination from the app menu.'
            }
            className={surfaceClass}
          >
            <div className="mt-5 grid gap-4">
              <InfoCard title={passLabels.currentStatus} description={membershipLabel}>
                <button
                  type="button"
                  onClick={onOpenNacomPass}
                  className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {passLabels.openModal}
                </button>
              </InfoCard>
              <div className="grid gap-4 sm:grid-cols-2">
                <InputCard label={passLabels.currentStatus}>
                  <p className="text-base font-semibold text-[color:var(--text-primary)]">
                    {membershipStatusLabel}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[color:var(--text-secondary)]">
                    {membershipStatusDescription}
                  </p>
                </InputCard>
                <InputCard label={membershipTierTitle}>
                  <p className="text-base font-semibold text-[color:var(--text-primary)]">
                    {activeMembership ? membershipLabel : labels.notSet}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[color:var(--text-secondary)]">
                    {membershipTierDescription}
                  </p>
                </InputCard>
              </div>
              <InfoCard title={membershipManageTitle} description={membershipManageDescription}>
                <button
                  type="button"
                  onClick={onOpenNacomPass}
                  className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {passLabels.manage}
                </button>
              </InfoCard>
            </div>
          </SectionCard>

          <SectionCard
            sectionRef={(el) => (sectionRefs.current.identity = el)}
            eyebrow={labels.identitySection}
            title={labels.identitySection}
            description={labels.identityIntro}
            isActive={activeSection === 'identity'}
          >
            <div className="mt-5 grid gap-4">
              <InputCard label={labels.email} hint={labels.emailHint}>
                <p className="mb-3 text-sm font-semibold text-[color:var(--text-primary)]">
                  {labels.currentEmail}: {currentEmail || labels.notSet}
                </p>
                <input
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={labels.placeholderEmail}
                  className="input-field"
                />
                <button
                  type="button"
                  onClick={() => void onUpdateEmail(email.trim())}
                  disabled={!email.trim() || identityLoading}
                  className="secondary-button mt-4 min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {identityLoading ? labels.loading : labels.updateEmail}
                </button>
              </InputCard>
              <InputCard label={labels.phone} hint={labels.phoneHint}>
                <p className="mb-3 text-sm font-semibold text-[color:var(--text-primary)]">
                  {labels.currentPhone}: {currentPhone || labels.noPhone}
                </p>
                <input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder={labels.placeholderPhone}
                  className="input-field"
                />
                <button
                  type="button"
                  onClick={() => void onUpdatePhone(phone.trim())}
                  disabled={!phone.trim() || identityLoading}
                  className="secondary-button mt-4 min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {identityLoading ? labels.loading : labels.updatePhone}
                </button>
              </InputCard>
            </div>
          </SectionCard>

          <SectionCard
            sectionRef={(el) => (sectionRefs.current.session = el)}
            eyebrow={sessionBadge}
            title={sessionBadge}
            description={
              language === 'tr'
                ? 'Oturum güvenliği, kilitli sohbet erişimi ve çıkış kontrolleri burada yönetilir.'
                : 'Session security, locked chats access, and sign-out controls are managed here.'
            }
            isActive={activeSection === 'session'}
          >
            <div className="mt-5 grid gap-4">
              <InfoCard title={lockedChatsTitle} description={lockedChatsDescription}>
                <div className="flex flex-wrap items-center gap-2">
                  {lockedChatsAvailabilityState === 'grace' ? (
                    <span className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
                      {lockedChatsGraceBadge}
                    </span>
                  ) : null}
                  {lockedChatsAvailabilityState === 'expired' ? (
                    <span className="inline-flex rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
                      {lockedChatsExpiredBadge}
                    </span>
                  ) : null}
                </div>
              </InfoCard>

              <InputCard label={passLabels.currentStatus}>
                <p className="text-base font-semibold text-[color:var(--text-primary)]">
                  {lockedChatsStatusLabel}
                </p>
                <p className="mt-2 text-sm leading-6 text-[color:var(--text-secondary)]">
                  {lockedChatsStatusDescription}
                </p>
              </InputCard>

              {canManageLockedChats ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {lockedChatPasswordConfigured ? (
                    <InputCard label={lockedChatsCurrentPasswordLabel}>
                      <input
                        type="password"
                        value={lockCurrentPassword}
                        onChange={(event) => setLockCurrentPassword(event.target.value)}
                        className="input-field"
                      />
                    </InputCard>
                  ) : null}
                  <InputCard label={lockedChatsNewPasswordLabel}>
                    <input
                      type="password"
                      value={lockNewPassword}
                      onChange={(event) => setLockNewPassword(event.target.value)}
                      className="input-field"
                    />
                  </InputCard>
                  <InputCard label={lockedChatsConfirmPasswordLabel}>
                    <input
                      type="password"
                      value={lockConfirmPassword}
                      onChange={(event) => setLockConfirmPassword(event.target.value)}
                      className="input-field"
                    />
                  </InputCard>
                </div>
              ) : (
                <InfoCard
                  title={lockedChatsTitle}
                  description={
                    language === 'tr'
                      ? 'Kilitli sohbet alanı yalnızca Premium ve Ultimate üyeliklerde açılır.'
                      : 'The locked chats area is available only with Premium and Ultimate memberships.'
                  }
                >
                  <button
                    type="button"
                    onClick={onOpenNacomPass}
                    className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                  >
                    {lockedChatsManageLabel}
                  </button>
                </InfoCard>
              )}

              {canManageLockedChats ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveLockedChatPassword({
                        currentPassword: lockCurrentPassword,
                        newPassword: lockNewPassword,
                        confirmPassword: lockConfirmPassword,
                      })
                    }
                    disabled={
                      lockedChatPasswordSaving ||
                      !lockNewPassword.trim() ||
                      !lockConfirmPassword.trim() ||
                      (lockedChatPasswordConfigured && !lockCurrentPassword.trim())
                    }
                    className="primary-button min-h-11 rounded-[16px] px-4 text-sm"
                  >
                    {lockedChatPasswordSaving ? labels.loading : lockedChatsSaveLabel}
                  </button>
                </div>
              ) : null}

              <InfoCard title={signOutLabel} description={signOutDescription}>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
                >
                  {signOutLabel}
                </button>
              </InfoCard>
            </div>
          </SectionCard>
        </div>
      </motion.aside>
    </motion.div>
  )
}

function SectionCard({
  children,
  eyebrow,
  title,
  description,
  sectionRef,
  className = '',
  isActive = false,
}: {
  children: ReactNode
  eyebrow: string
  title: string
  description: string
  sectionRef: (element: HTMLElement | null) => void
  className?: string
  isActive?: boolean
}) {
  return (
    <section
      ref={sectionRef}
      className={`premium-card settings-section-card relative overflow-hidden rounded-[32px] p-5 shadow-[var(--shadow-soft)] transition-all duration-200 ease-out sm:p-6 ${isActive ? 'border-[color:var(--border-strong)] shadow-[var(--shadow-accent)]' : ''} ${className}`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),transparent_20%)]" />
      <div className="relative">
        <p
          className={`text-[10px] font-semibold uppercase tracking-[0.3em] ${isActive ? 'text-[color:var(--accent)]' : 'text-[color:var(--text-muted)]'}`}
        >
          {eyebrow}
        </p>
        <h4 className="mt-3 text-[1.35rem] font-semibold tracking-[-0.03em] text-[color:var(--text-primary)]">
          {title}
        </h4>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-secondary)]">
          {description}
        </p>
        {children}
      </div>
    </section>
  )
}

function InputCard({
  children,
  label,
  hint,
}: {
  children: ReactNode
  label?: string
  hint?: string
}) {
  return (
    <div className="rounded-[26px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_82%,transparent),color-mix(in_srgb,var(--surface-elevated)_88%,transparent))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      {label ? (
        <span className="mb-3 block text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
          {label}
        </span>
      ) : null}
      {children}
      {hint ? (
        <p className="mt-2 text-xs leading-6 text-[color:var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  )
}

function InfoCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="rounded-[26px] border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_82%,transparent),color-mix(in_srgb,var(--surface-elevated)_88%,transparent))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[color:var(--text-primary)]">{title}</p>
          <p className="mt-2 max-w-lg text-sm leading-6 text-[color:var(--text-secondary)]">
            {description}
          </p>
        </div>
        {children}
      </div>
    </div>
  )
}
