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
    favoriteConversation: string
    unfavoriteConversation: string
    lockConversation: string
    unlockConversation: string
    lockedChatsUpgrade: string
    clearConversation: string
    clearingConversation: string
    deleteConversation: string
    deletingConversation: string
    lastActivity: string
    noBio: string
    backToInbox: string
    closeConversation: string
  }
  onStartConversation: () => void
  onToggleFavoriteConversation?: () => void
  onToggleLockConversation?: () => void
  onClearConversation?: () => void
  onDeleteConversation?: () => void
  onOpenNacomPass?: () => void
  onCloseConversation?: () => void
  isFavoriteConversation?: boolean
  isFavoriteConversationPending?: boolean
  isLockedConversation?: boolean
  isLockConversationPending?: boolean
  canManageLockedChats?: boolean
  isClearingConversation?: boolean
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
  onToggleFavoriteConversation,
  onToggleLockConversation,
  onClearConversation,
  onDeleteConversation,
  onOpenNacomPass,
  onCloseConversation,
  isFavoriteConversation = false,
  isFavoriteConversationPending = false,
  isLockedConversation = false,
  isLockConversationPending = false,
  canManageLockedChats = false,
  isClearingConversation = false,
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
  const canFavoriteConversation = hasConversation && Boolean(onToggleFavoriteConversation)
  const canClearConversation = hasConversation && Boolean(onClearConversation)
  const canDeleteConversation = hasConversation && Boolean(onDeleteConversation)
  const canToggleLockConversation = hasConversation && Boolean(onToggleLockConversation)
  const canOpenLockedChatsUpgrade =
    hasConversation && !canManageLockedChats && !isLockedConversation && Boolean(onOpenNacomPass)
  const canCloseConversation = Boolean(profile && onCloseConversation)
  const canStartConversation = !hasConversation && Boolean(profile) && allowConversationStart
  const canOpenActionMenu =
    canFavoriteConversation ||
    canToggleLockConversation ||
    canOpenLockedChatsUpgrade ||
    canClearConversation ||
    canDeleteConversation
  const isActionMenuOpen = isMenuOpen && canOpenActionMenu
  const headerClassName = `chat-header-shell ${profile ? 'chat-header-shell-active' : ''} shrink-0 overflow-hidden border-b border-[color:var(--border-soft)] px-4 py-4 sm:px-5 sm:py-5 ${appThemeClass} ${appGlowClass} ${surfaceClass}`.trim()
  const stateChipClassName = `chat-header-state-chip ${hasConversation ? 'chat-header-state-chip-active' : 'chat-header-state-chip-idle'} rounded-full border border-[color:var(--border-soft)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)]`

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
    <header className={headerClassName}>
      {showMobileBackButton ? (
        <div className="mb-4 xl:hidden">
          <button
            type="button"
            onClick={onMobileBack}
            className="secondary-button chat-header-back-button min-h-10 rounded-[14px] px-3 text-xs font-semibold"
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
          <div className="chat-header-avatar-shell rounded-[24px]">
            <Avatar name={profileName} src={avatarUrl} size="lg" />
          </div>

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
              <span className={stateChipClassName}>
                {hasConversation ? labels.conversationReady : labels.conversationNotCreated}
              </span>
            </div>

            <div className="chat-header-secondary-row mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="chat-header-handle text-sm font-medium text-[color:var(--text-secondary)]">
                {profile ? `@${profile.username}` : labels.unknownPresence}
              </p>
              <span className="chat-header-presence-pill inline-flex items-center gap-2 text-sm text-[color:var(--text-secondary)]">
                <span
                  className={`chat-header-presence-dot h-2 w-2 rounded-full ${
                    hasPresence ? 'bg-[color:var(--success)]' : 'bg-[color:var(--text-muted)]'
                  }`}
                />
                {presenceLabel}
              </span>
            </div>

            <p className="chat-header-bio mt-3 max-w-3xl text-sm leading-6 text-[color:var(--text-secondary)]">
              {profile?.bio?.trim() || labels.noBio}
            </p>
            <p className="chat-header-activity mt-2 text-[12px] text-[color:var(--text-muted)]">
              {activityLabel}
            </p>
          </div>
        </div>

        {canOpenActionMenu || canCloseConversation || canStartConversation ? (
          <div className="flex shrink-0 items-center gap-2 self-start xl:self-center">
            {canCloseConversation ? (
              <button
                type="button"
                onClick={onCloseConversation}
                aria-label={labels.closeConversation}
                className="chat-header-close-button inline-flex h-11 items-center justify-center rounded-[16px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--text-secondary)] transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--surface-elevated)] hover:text-[color:var(--text-primary)]"
              >
                {labels.closeConversation}
              </button>
            ) : null}

            {canOpenActionMenu ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsMenuOpen((current) => !current)}
                  disabled={isDeletingConversation || isClearingConversation}
                  aria-haspopup="menu"
                  aria-expanded={isActionMenuOpen}
                  aria-label={labels.conversationActions}
                  className="chat-header-action-button inline-flex h-11 w-11 items-center justify-center rounded-[16px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-secondary)] transition hover:border-[color:var(--border-strong)] hover:bg-[color:var(--surface-elevated)] hover:text-[color:var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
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
                    className="chat-header-action-menu absolute right-0 top-[calc(100%+0.55rem)] z-20 min-w-[180px] rounded-[18px] border border-[color:var(--border-soft)] bg-[color:var(--surface-elevated)] p-2 shadow-[0_18px_44px_rgba(2,10,22,0.18)] backdrop-blur"
                  >
                    {canFavoriteConversation ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false)
                          onToggleFavoriteConversation?.()
                        }}
                        disabled={isFavoriteConversationPending}
                        className="flex w-full items-center rounded-[14px] px-3 py-2.5 text-left text-sm font-semibold text-[color:var(--text-primary)] transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isFavoriteConversation
                          ? labels.unfavoriteConversation
                          : labels.favoriteConversation}
                      </button>
                    ) : null}

                    {canToggleLockConversation ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false)
                          onToggleLockConversation?.()
                        }}
                        disabled={isLockConversationPending}
                        className="flex w-full items-center rounded-[14px] px-3 py-2.5 text-left text-sm font-semibold text-[color:var(--text-primary)] transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isLockedConversation ? labels.unlockConversation : labels.lockConversation}
                      </button>
                    ) : null}

                    {canOpenLockedChatsUpgrade ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false)
                          onOpenNacomPass?.()
                        }}
                        className="flex w-full items-center rounded-[14px] px-3 py-2.5 text-left text-sm font-semibold text-[color:var(--accent)] transition hover:bg-[color:var(--surface-muted)]"
                      >
                        {labels.lockedChatsUpgrade}
                      </button>
                    ) : null}

                    {canClearConversation ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false)
                          onClearConversation?.()
                        }}
                        disabled={isClearingConversation}
                        className="flex w-full items-center rounded-[14px] px-3 py-2.5 text-left text-sm font-semibold text-[color:var(--text-primary)] transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isClearingConversation ? labels.clearingConversation : labels.clearConversation}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false)
                        onDeleteConversation?.()
                      }}
                      disabled={isDeletingConversation}
                      className="chat-header-action-danger flex w-full items-center rounded-[14px] px-3 py-2.5 text-left text-sm font-semibold text-[color:var(--danger,#d44949)] transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isDeletingConversation
                        ? labels.deletingConversation
                        : labels.deleteConversation}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {canStartConversation ? (
              <button
                type="button"
                onClick={onStartConversation}
                disabled={isCreatingConversation}
                className="primary-button chat-header-start-button min-h-11 rounded-[16px] px-4 text-sm"
              >
                {isCreatingConversation ? '...' : labels.startConversation}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  )
}
