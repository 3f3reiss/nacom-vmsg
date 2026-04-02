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
}: ConversationListProps) {
  if (items.length === 0) {
    return (
      <div className="sidebar-empty-state text-sm leading-6">
        <p>{emptyLabel}</p>
      </div>
    )
  }

  const rowButtonClass = 'conversation-row-button flex-1'

  return (
    <div className="space-y-1.5">
      {items.map((item) => {
        const isSelected = item.profile.id === selectedProfileId
        const preview =
          item.lastMessage?.content || item.profile.bio?.trim() || `@${item.profile.username}`
        const isPending = actionProfileId === item.profile.id
        const hasConversation = Boolean(item.conversation)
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
                        <span
                          className={`conversation-row-status ${
                            hasConversation ? 'conversation-row-status-open' : ''
                          }`}
                        >
                          {hasConversation ? openLabel : newLabel}
                        </span>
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
