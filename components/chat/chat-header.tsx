import { useEffect, useRef, useState } from 'react'
import {
  NacomPassMembership,
  NacomPassPreferences,
  Profile,
} from '../../lib/app-types'
import {
  formatDateLabel,
  formatPresence,
  formatTime,
  getProfileName,
} from '../../lib/profile-utils'
import {
  getNacomPassFontClass,
  getNacomPassGlowClass,
  getNacomPassSurfaceClass,
} from '../../lib/nacom-pass'
import { Avatar } from '../ui/avatar'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'

type ChatHeaderProps = {
  profile: Profile | null
  avatarUrl?: string | null
  language: 'tr' | 'en'
  membership?: NacomPassMembership | null
  preferences?: NacomPassPreferences | null
  appThemeClass?: string
  appGlowClass?: string
  hasConversation: boolean
  isCreatingConversation: boolean
  allowConversationStart: boolean
  lastMessageAt: string | null
  labels: {
    conversationWith: string
    unknownPresence: string
    startConversation: string
    conversationReady: string
    conversationNotCreated: string
    conversationActions: string
    deleteConversation: string
    deletingConversation: string
    lastActivity: string
    noBio: string
    backToInbox: string
  }
  onStartConversation: () => void
  onDeleteConversation?: () => void
  isDeletingConversation?: boolean
  showMobileBackButton?: boolean
  onMobileBack?: () => void
}

export function ChatHeader({
  profile,
  avatarUrl,
  language,
  membership,
  preferences,
  appThemeClass = '',
  appGlowClass = '',
  hasConversation,
  isCreatingConversation,
  allowConversationStart,
  lastMessageAt,
  labels,
  onStartConversation,
  onDeleteConversation,
  isDeletingConversation = false,
  showMobileBackButton = false,
  onMobileBack,
}: ChatHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const profileName = profile ? getProfileName(profile) : labels.conversationWith
  const hasPresence = Boolean(profile?.last_seen_at)
  const presenceLabel = profile
    ? formatPresence(profile.last_seen_at, language)
    : labels.unknownPresence
  const activityLabel = lastMessageAt
    ? `${labels.lastActivity} ${formatDateLabel(lastMessageAt, language)} · ${formatTime(lastMessageAt, language)}`
    : hasConversation
      ? labels.conversationReady
      : labels.conversationNotCreated
  const surfaceClass = `${getNacomPassSurfaceClass(membership, preferences)} ${getNacomPassGlowClass(membership, preferences)}`.trim()
  const fontClass = getNacomPassFontClass(membership, preferences)
  const canDeleteConversation = hasConversation && Boolean(onDeleteConversation)
  const isActionMenuOpen = isMenuOpen && canDeleteConversation && !isDeletingConversation

  useEffect(() => {
    if (!isActionMenuOpen) {
      return
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isActionMenuOpen])

  return (
    <header
      className={`chat-header-shell shrink-0 border-b border-[color:var(--border-soft)] px-4 py-4 sm:px-5 sm:py-5 ${appThemeClass} ${appGlowClass} ${surfaceClass}`.trim()}
    >
      {showMobileBackButton ? (
        <div className="mb-4 xl:hidden">
          <button
            type="button"
            onClick={onMobileBack}
            className="secondary-button min-h-10 rounded-[14px] px-3 text-xs font-semibold"
          >
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4 stroke-current"
              fill="none"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12.5 4.5L7 10l5.5 5.5"
              />
            </svg>
            {labels.backToInbox}
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={profileName} src={avatarUrl} size="lg" />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <NacomPassIdentity
                name={profileName}
                membership={membership}
                language={language}
                size="lg"
                showTier
                className={`max-w-full ${fontClass}`}
              />
              <span className="rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
                {hasConversation ? labels.conversationReady : labels.conversationNotCreated}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-sm font-medium text-[color:var(--text-secondary)]">
                {profile ? `@${profile.username}` : labels.unknownPresence}
              </p>
              <span className="inline-flex items-center gap-2 text-sm text-[color:var(--text-secondary)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasPresence ? 'bg-[color:var(--success)]' : 'bg-[color:var(--text-muted)]'
                  }`}
                />
                {presenceLabel}
              </span>
            </div>

            <p className="mt-3 max-w-3xl text-sm leading-6 text-[color:var(--text-secondary)]">
              {profile?.bio?.trim() || labels.noBio}
            </p>
            <p className="mt-2 text-[12px] text-[color:var(--text-muted)]">{activityLabel}</p>
          </div>
        </div>

        {canDeleteConversation ? (
          <div ref={menuRef} className="relative shrink-0 self-start xl:self-center">
            <button
              type="button"
              onClick={() => setIsMenuOpen((current) => !current)}
              disabled={isDeletingConversation}
              aria-haspopup="menu"
              aria-expanded={isActionMenuOpen}
              aria-label={labels.conversationActions}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[16px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-secondary)] transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--surface-elevated)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                viewBox="0 0 20 20"
                className="h-5 w-5 fill-current"
                aria-hidden="true"
              >
                <circle cx="5" cy="10" r="1.5" />
                <circle cx="10" cy="10" r="1.5" />
                <circle cx="15" cy="10" r="1.5" />
              </svg>
            </button>

            {isActionMenuOpen ? (
              <div
                role="menu"
                aria-label={labels.conversationActions}
                className="absolute right-0 top-[calc(100%+0.55rem)] z-20 min-w-[180px] rounded-[18px] border border-[color:var(--border-soft)] bg-[color:var(--surface-elevated)] p-2 shadow-[0_18px_44px_rgba(2,10,22,0.18)] backdrop-blur"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false)
                    onDeleteConversation?.()
                  }}
                  disabled={isDeletingConversation}
                  className="flex w-full items-center rounded-[14px] px-3 py-2.5 text-left text-sm font-semibold text-[color:var(--danger,#d44949)] transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isDeletingConversation ? labels.deletingConversation : labels.deleteConversation}
                </button>
              </div>
            ) : null}
          </div>
        ) : !hasConversation && profile && allowConversationStart ? (
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={onStartConversation}
              disabled={isCreatingConversation}
              className="primary-button min-h-11 rounded-[16px] px-4 text-sm"
            >
              {isCreatingConversation ? '...' : labels.startConversation}
            </button>
          </div>
        ) : null}
      </div>
    </header>
  )
}
