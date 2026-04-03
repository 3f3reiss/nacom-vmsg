import { NacomPassMembership, SidebarItem } from '../../lib/app-types'
import { formatTime, getProfileName } from '../../lib/profile-utils'
import { Avatar } from '../ui/avatar'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'

type ConversationListProps = {
  language: 'tr' | 'en'
  items: SidebarItem[]
  selectedProfileId: string | null
  emptyLabel: string
  openLabel: string
  newLabel: string
  onSelect: (profileId: string) => void
  avatarUrls: Record<string, string | null>
  membershipsByUserId: Record<string, NacomPassMembership | null>
  onAction?: (profileId: string) => void
  actionProfileId?: string | null
  favoriteConversationIds?: string[]
  onToggleFavorite?: (conversationId: string) => void
  favoriteActionConversationId?: string | null
}

export function ConversationList({
  language,
  items,
  selectedProfileId,
  emptyLabel,
  openLabel,
  newLabel,
  onSelect,
  avatarUrls,
  membershipsByUserId,
  onAction,
  actionProfileId,
  favoriteConversationIds = [],
  onToggleFavorite,
  favoriteActionConversationId,
}: ConversationListProps) {
  if (items.length === 0) {
    return (
      <div className="sidebar-empty-state text-sm leading-6">
        <p>{emptyLabel}</p>
      </div>
    )
  }

  const rowButtonClass = 'conversation-row-button flex-1'
  const favoriteConversationIdSet = new Set(favoriteConversationIds)

  return (
    <div className="space-y-1.5">
      {items.map((item) => {
        const isSelected = item.profile.id === selectedProfileId
        const preview =
          item.lastMessage?.content || item.profile.bio?.trim() || `@${item.profile.username}`
        const isPending = actionProfileId === item.profile.id
        const hasConversation = Boolean(item.conversation)
        const isFavorite =
          item.conversation?.id ? favoriteConversationIdSet.has(item.conversation.id) : false
        const isFavoritePending =
          favoriteActionConversationId !== null &&
          item.conversation?.id === favoriteActionConversationId
        const membership = membershipsByUserId[item.profile.id] ?? null

        return (
          <article
            key={item.profile.id}
            className={`sidebar-row ${isSelected ? 'sidebar-row-selected' : ''}`}
          >
            <div className="conversation-row-shell flex items-start gap-3 px-3 py-2.5">
              <div className="conversation-row-avatar">
                <Avatar
                  name={getProfileName(item.profile)}
                  src={avatarUrls[item.profile.id]}
                  size="sm"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onSelect(item.profile.id)}
                    className={rowButtonClass}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <NacomPassIdentity
                          name={getProfileName(item.profile)}
                          membership={membership}
                          language={language}
                          size="md"
                          className="max-w-full"
                        />
                        <p className="conversation-row-handle mt-0.5 truncate text-[11px] text-[color:var(--text-muted)]">
                          @{item.profile.username}
                        </p>
                      </div>

                      <div className="conversation-row-meta shrink-0 text-right">
                        <p className="conversation-row-time">
                          {item.lastMessage?.created_at
                            ? formatTime(item.lastMessage.created_at, language)
                            : '--:--'}
                        </p>
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <span
                            className={`conversation-row-status ${
                              hasConversation ? 'conversation-row-status-open' : ''
                            }`}
                          >
                            {hasConversation ? openLabel : newLabel}
                          </span>
                          {hasConversation && item.conversation && onToggleFavorite ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                onToggleFavorite(item.conversation!.id)
                              }}
                              disabled={isFavoritePending}
                              aria-label={
                                language === 'tr'
                                  ? isFavorite
                                    ? 'Favorilerden çıkar'
                                    : 'Favorilere ekle'
                                  : isFavorite
                                    ? 'Remove from favorites'
                                    : 'Add to favorites'
                              }
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                                isFavorite
                                  ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)] text-[color:var(--accent)]'
                                  : 'border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-muted)] hover:border-[color:var(--border-strong)] hover:text-[color:var(--text-primary)]'
                              } disabled:cursor-not-allowed disabled:opacity-60`}
                            >
                              {isFavoritePending ? (
                                <span className="text-[10px]">...</span>
                              ) : (
                                <svg
                                  viewBox="0 0 20 20"
                                  className="h-3.5 w-3.5 fill-current"
                                  aria-hidden="true"
                                >
                                  <path d="M10 2.95l1.92 3.9 4.3.63-3.11 3.03.73 4.28L10 12.77 6.16 14.8l.73-4.28L3.78 7.48l4.3-.63L10 2.95z" />
                                </svg>
                              )}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <p className="conversation-row-preview pr-2">{preview}</p>
                  </button>

                  {!hasConversation && onAction ? (
                    <button
                      type="button"
                      onClick={() => onAction(item.profile.id)}
                      disabled={isPending}
                      className={`sidebar-row-action mt-0.5 inline-flex min-h-8 items-center px-3 text-[10px] font-semibold uppercase tracking-[0.18em] ${
                        isPending
                          ? 'border-[color:var(--border-strong)] bg-[color:var(--accent-soft)] text-[color:var(--accent-strong)]'
                          : ''
                      }`}
                    >
                      {isPending ? '...' : newLabel}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}
