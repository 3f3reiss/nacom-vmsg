import {
  ChatRequestListItem,
  NacomPassMembership,
  NacomPassPreferences,
  PrivateProfileSearchResult,
  Profile,
  SidebarItem,
} from '../../lib/app-types'
import { BrandMark } from '../ui/brand-mark'
import { Avatar } from '../ui/avatar'
import { getProfileName } from '../../lib/profile-utils'
import {
  getNacomPassAppGlowClass,
  getNacomPassAppThemeClass,
  getNacomPassFontClass,
  getNacomPassGlowClass,
  getNacomPassSurfaceClass,
} from '../../lib/nacom-pass'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'
import { ConversationList } from './conversation-list'

type ChatSidebarProps = {
  language: 'tr' | 'en'
  labels: {
    appName: string
    title: string
    subtitle: string
    directoryLabel: string
    searchPlaceholder: string
    conversationEmptyLabel: string
    conversationsLabel: string
    existingConversation: string
    selfProfile: string
    settingsButton: string
    nacomPassButton: string
    secureSession: string
    privateSearchTitle: string
    privateSearchDescription: string
    privateSearchPlaceholder: string
    privateSearchAction: string
    privateSearchHint: string
    privateSearchEmpty: string
    privateSearchResult: string
    privateSearchLocked: string
    requestsTitle: string
    requestsEmpty: string
    requestIncoming: string
    requestOutgoing: string
    requestSend: string
    requestAccept: string
    requestReject: string
    requestCancel: string
    requestIncomingHint: string
    requestOutgoingHint: string
  }
  currentProfile: Profile | null
  currentAvatarUrl?: string | null
  currentMembership?: NacomPassMembership | null
  currentPreferences?: NacomPassPreferences | null
  requestItems: ChatRequestListItem[]
  conversationItems: SidebarItem[]
  selectedProfileId: string | null
  searchValue: string
  onSearchChange: (value: string) => void
  onSelectProfile: (profileId: string) => void
  onSendChatRequest: (profileId: string) => void
  onAcceptRequest: (requestId: string) => void
  onRejectRequest: (requestId: string) => void
  onCancelRequest: (requestId: string) => void
  onOpenSettings: () => void
  onOpenNacomPass: () => void
  avatarUrls: Record<string, string | null>
  membershipsByUserId: Record<string, NacomPassMembership | null>
  summary: {
    requests: number
    conversations: number
  }
  privateSearchValue: string
  onPrivateSearchChange: (value: string) => void
  onPrivateSearchSubmit: () => void
  privateSearchLoading: boolean
  privateSearchMessage: string
  privateSearchResult: PrivateProfileSearchResult | null
  requestActionKey: string | null
}

export function ChatSidebar({
  language,
  labels,
  currentProfile,
  currentAvatarUrl,
  currentMembership,
  currentPreferences,
  requestItems,
  conversationItems,
  selectedProfileId,
  searchValue,
  onSearchChange,
  onSelectProfile,
  onSendChatRequest,
  onAcceptRequest,
  onRejectRequest,
  onCancelRequest,
  onOpenSettings,
  onOpenNacomPass,
  avatarUrls,
  membershipsByUserId,
  summary,
  privateSearchValue,
  onPrivateSearchChange,
  onPrivateSearchSubmit,
  privateSearchLoading,
  privateSearchMessage,
  privateSearchResult,
  requestActionKey,
}: ChatSidebarProps) {
  const privateSearchRequest = privateSearchResult?.request ?? null
  const appThemeClass = getNacomPassAppThemeClass(currentMembership, currentPreferences)
  const appGlowClass = getNacomPassAppGlowClass(currentMembership, currentPreferences)
  const selfSurfaceClass = `${getNacomPassSurfaceClass(currentMembership, currentPreferences)} ${getNacomPassGlowClass(currentMembership, currentPreferences)}`.trim()
  const selfFontClass = getNacomPassFontClass(currentMembership, currentPreferences)
  const searchInputClass =
    'input-field sidebar-search-input min-h-[3rem] rounded-[14px] border-transparent bg-[color:var(--surface-canvas)] px-4 text-[14px] shadow-none'
  const sidebarRowClass = 'sidebar-row block w-full text-left'
  const rowButtonClass =
    'conversation-row-button flex w-full items-start gap-3 text-left'
  const rowActionsClass = 'conversation-row-actions mt-3 flex flex-wrap gap-2 pl-[3.5rem]'
  const discoveryEyebrow = language === 'tr' ? 'KEŞİF' : 'DISCOVERY'
  const discoveryTitle =
    language === 'tr' ? 'Yeni bir sohbet için hazırsınız' : 'Ready for a new conversation'
  const discoveryDescription =
    language === 'tr'
      ? 'Listeden bir kişiyi seçin veya kullanıcı adı ile özel arama yapıp yeni bir bağlantı başlatın.'
      : 'Pick someone from the list or use private search with a username to start a new connection.'
  const conversationSectionHint =
    language === 'tr'
      ? 'Son aktif sohbetleriniz burada sıralanır.'
      : 'Your most recent active chats appear here.'
  const requestSectionHint =
    language === 'tr'
      ? 'Bekleyen istekleri buradan yönetebilirsiniz.'
      : 'Manage pending requests from here.'
  const privateSearchSectionHint =
    language === 'tr'
      ? 'Kullanıcı adıyla doğrudan kişi bulun ve güvenli sohbet isteği gönderin.'
      : 'Find someone directly by username and send a secure chat request.'

  return (
    <aside
      className={`premium-panel sidebar-shell flex min-h-0 flex-col overflow-hidden rounded-[30px] ${appThemeClass} ${appGlowClass}`.trim()}
    >
      <div className="sidebar-top-shell">
        <div className="relative z-10 flex items-center justify-between gap-3">
          <BrandMark label={labels.appName} caption={labels.directoryLabel} compact />
          <MetricBadge label={labels.secureSession} value={summary.conversations} />
        </div>

        <div className="relative z-10 mt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="sidebar-overline text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
                {labels.title}
              </p>
              <p className="sidebar-lead-copy mt-2 max-w-[18rem] text-sm leading-6 text-[color:var(--text-secondary)]">
                {labels.subtitle}
              </p>
            </div>

            <div className="hidden shrink-0 items-center gap-2 xl:flex">
              <MetricBadge label={labels.conversationsLabel} value={summary.conversations} />
            </div>
          </div>

          <div className="sidebar-search-shell mt-4 px-4 py-3">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[color:var(--text-muted)]">
                {labels.conversationsLabel}
              </p>
              <div className="flex items-center gap-2 xl:hidden">
                <MetricBadge label={labels.conversationsLabel} value={summary.conversations} compact />
              </div>
            </div>

            <label className="block">
              <input
                value={searchValue}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={labels.searchPlaceholder}
                className={searchInputClass}
              />
            </label>
          </div>

          <div className="sidebar-discovery-card mt-4 px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="sidebar-overline text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
                  {discoveryEyebrow}
                </p>
                <p className="mt-2 text-sm font-semibold text-[color:var(--text-primary)]">
                  {discoveryTitle}
                </p>
                <p className="mt-2 text-xs leading-6 text-[color:var(--text-secondary)]">
                  {discoveryDescription}
                </p>
              </div>

              <span className="sidebar-discovery-chip shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[color:var(--text-secondary)]">
                {labels.privateSearchAction}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="soft-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-3">
        <section className="sidebar-section px-1">
          <SectionHeader title={labels.requestsTitle} count={summary.requests} />
          <p className="sidebar-section-copy mt-2 px-1 text-xs leading-6 text-[color:var(--text-secondary)]">
            {requestSectionHint}
          </p>
          <div className="mt-3">
            {requestItems.length > 0 ? (
              <div className="space-y-2">
                {requestItems.map((item) => (
                  <div
                    key={item.request.id}
                    className={`${sidebarRowClass} ${
                      selectedProfileId === item.profile.id ? 'sidebar-row-selected' : ''
                    }`}
                  >
                    <div className="conversation-row-shell px-3 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(item.profile.id)}
                        className={rowButtonClass}
                      >
                        <div className="conversation-row-avatar">
                          <Avatar
                            name={getProfileName(item.profile)}
                            src={avatarUrls[item.profile.id]}
                            size="sm"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <NacomPassIdentity
                                name={getProfileName(item.profile)}
                                membership={membershipsByUserId[item.profile.id] ?? null}
                                language={language}
                                size="md"
                                className="max-w-full"
                              />
                              <p className="conversation-row-handle mt-0.5 truncate text-[11px] text-[color:var(--text-muted)]">
                                @{item.profile.username}
                              </p>
                            </div>
                            <span className="conversation-row-status conversation-row-status-open conversation-row-status-request">
                              {item.direction === 'incoming'
                                ? labels.requestIncoming
                                : labels.requestOutgoing}
                            </span>
                          </div>

                          <p className="conversation-row-preview pr-2">
                            {item.direction === 'incoming'
                              ? labels.requestIncomingHint
                              : labels.requestOutgoingHint}
                          </p>
                        </div>
                      </button>

                      <div className={rowActionsClass}>
                        {item.direction === 'incoming' ? (
                          <>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                onAcceptRequest(item.request.id)
                              }}
                              disabled={requestActionKey === item.request.id}
                              className="primary-button min-h-10 rounded-[14px] px-3 text-xs"
                            >
                              {requestActionKey === item.request.id
                                ? '...'
                                : labels.requestAccept}
                            </button>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                onRejectRequest(item.request.id)
                              }}
                              disabled={requestActionKey === item.request.id}
                              className="secondary-button min-h-10 rounded-[14px] px-3 text-xs"
                            >
                              {labels.requestReject}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              onCancelRequest(item.request.id)
                            }}
                            disabled={requestActionKey === item.request.id}
                            className="secondary-button min-h-10 rounded-[14px] px-3 text-xs"
                          >
                            {requestActionKey === item.request.id ? '...' : labels.requestCancel}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sidebar-empty-state">
                <p>{labels.requestsEmpty}</p>
              </div>
            )}
          </div>
        </section>

        <section className="sidebar-section px-1">
          <SectionHeader title={labels.conversationsLabel} count={summary.conversations} />
          <p className="sidebar-section-copy mt-2 px-1 text-xs leading-6 text-[color:var(--text-secondary)]">
            {conversationSectionHint}
          </p>
          <div className="mt-3">
            <ConversationList
              language={language}
              items={conversationItems}
              selectedProfileId={selectedProfileId}
              emptyLabel={labels.conversationEmptyLabel}
              openLabel={labels.existingConversation}
              newLabel={labels.existingConversation}
              onSelect={onSelectProfile}
              avatarUrls={avatarUrls}
              membershipsByUserId={membershipsByUserId}
            />
          </div>
        </section>

        <section className="sidebar-section px-1">
          <SectionHeader title={labels.privateSearchTitle} count={privateSearchResult ? 1 : 0} />
          <p className="sidebar-section-copy mt-2 px-1 text-xs leading-6 text-[color:var(--text-secondary)]">
            {privateSearchSectionHint}
          </p>
          <div className="sidebar-search-shell mt-3 space-y-3 px-4 py-4">
            <div>
              <p className="text-sm font-semibold text-[color:var(--text-primary)]">
                {labels.privateSearchDescription}
              </p>
              <p className="mt-2 text-xs leading-6 text-[color:var(--text-secondary)]">
                {labels.privateSearchHint}
              </p>
            </div>

            <div className="flex gap-2">
              <input
                value={privateSearchValue}
                onChange={(event) => onPrivateSearchChange(event.target.value)}
                placeholder={labels.privateSearchPlaceholder}
                className={`${searchInputClass} flex-1`}
              />
              <button
                type="button"
                onClick={onPrivateSearchSubmit}
                disabled={privateSearchLoading || !privateSearchValue.trim()}
                className="secondary-button min-h-[3rem] rounded-[14px] px-4 text-sm"
              >
                {privateSearchLoading ? '...' : labels.privateSearchAction}
              </button>
            </div>

            <div className="sidebar-empty-state text-sm leading-6">
              <p>{privateSearchMessage || labels.privateSearchEmpty}</p>
            </div>

            {privateSearchResult ? (
              <div
                className={`${sidebarRowClass} ${
                  selectedProfileId === privateSearchResult.profile.id ? 'sidebar-row-selected' : ''
                }`}
              >
                <div className="conversation-row-shell px-3 py-3">
                  <button
                    type="button"
                    onClick={() => onSelectProfile(privateSearchResult.profile.id)}
                    className={rowButtonClass}
                  >
                    <div className="conversation-row-avatar">
                      <Avatar
                        name={getProfileName(privateSearchResult.profile)}
                        src={avatarUrls[privateSearchResult.profile.id]}
                        size="sm"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <NacomPassIdentity
                            name={getProfileName(privateSearchResult.profile)}
                            membership={membershipsByUserId[privateSearchResult.profile.id] ?? null}
                            language={language}
                            size="md"
                            className="max-w-full"
                          />
                          <p className="conversation-row-handle mt-0.5 truncate text-[11px] text-[color:var(--text-muted)]">
                            @{privateSearchResult.profile.username}
                          </p>
                        </div>
                        <span className="conversation-row-status conversation-row-status-open conversation-row-status-request">
                          {privateSearchResult.conversation
                            ? labels.existingConversation
                            : labels.privateSearchResult}
                        </span>
                      </div>

                      <p className="conversation-row-preview pr-2">
                        {privateSearchResult.conversation
                          ? labels.existingConversation
                          : privateSearchRequest?.target_id === currentProfile?.id
                            ? labels.requestIncomingHint
                            : privateSearchRequest
                              ? labels.requestOutgoingHint
                              : labels.privateSearchLocked}
                      </p>
                    </div>
                  </button>

                  {!privateSearchResult.conversation ? (
                    <div className={rowActionsClass}>
                      {privateSearchRequest &&
                      privateSearchRequest.target_id === currentProfile?.id ? (
                        <>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              onAcceptRequest(privateSearchRequest.id)
                            }}
                            disabled={requestActionKey === privateSearchRequest.id}
                            className="primary-button min-h-10 rounded-[14px] px-3 text-xs"
                          >
                            {requestActionKey === privateSearchRequest.id
                              ? '...'
                              : labels.requestAccept}
                          </button>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              onRejectRequest(privateSearchRequest.id)
                            }}
                            disabled={requestActionKey === privateSearchRequest.id}
                            className="secondary-button min-h-10 rounded-[14px] px-3 text-xs"
                          >
                            {labels.requestReject}
                          </button>
                        </>
                      ) : privateSearchRequest ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onCancelRequest(privateSearchRequest.id)
                          }}
                          disabled={requestActionKey === privateSearchRequest.id}
                          className="secondary-button min-h-10 rounded-[14px] px-3 text-xs"
                        >
                          {requestActionKey === privateSearchRequest.id
                            ? '...'
                            : labels.requestCancel}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onSendChatRequest(privateSearchResult.profile.id)
                          }}
                          disabled={requestActionKey === privateSearchResult.profile.id}
                          className="primary-button min-h-10 rounded-[14px] px-3 text-xs"
                        >
                          {requestActionKey === privateSearchResult.profile.id
                            ? '...'
                            : labels.requestSend}
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <div className="sidebar-profile-shell">
        <div
          className={`sidebar-profile-card sidebar-profile-card-compact ${selfSurfaceClass}`}
        >
          <Avatar
            name={currentProfile ? getProfileName(currentProfile) : labels.appName}
            src={currentAvatarUrl}
            size="md"
          />

          <div className="sidebar-profile-meta">
            <NacomPassIdentity
              name={currentProfile ? getProfileName(currentProfile) : labels.appName}
              membership={currentMembership}
              language={language}
              size="md"
              className={`max-w-full ${selfFontClass}`}
            />
            <p className="truncate text-[12px] text-[color:var(--text-secondary)]">
              {currentProfile ? `@${currentProfile.username}` : labels.directoryLabel}
            </p>
          </div>

          <div className="sidebar-profile-actions">
            <button
              type="button"
              onClick={onOpenNacomPass}
              aria-label={labels.nacomPassButton}
              title={labels.nacomPassButton}
              className="sidebar-pass-button"
            >
              <span className="sidebar-pass-button-icon" aria-hidden="true">
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
                  <path d="M10 1.8l2.1 4.25 4.7.68-3.4 3.3.8 4.67L10 12.6 5.8 14.7l.8-4.67-3.4-3.3 4.7-.68L10 1.8z" />
                </svg>
              </span>
              <span>{labels.nacomPassButton}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={labels.settingsButton}
              title={labels.settingsButton}
              className="sidebar-icon-button"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4 stroke-current" fill="none" strokeWidth="1.7">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10 2.9l1.1.42a1.3 1.3 0 001.3-.18l.9-.68 1.92 1.92-.68.9a1.3 1.3 0 00-.18 1.3l.42 1.1c.16.42.56.73 1.01.8l1.13.18v2.72l-1.13.18c-.45.07-.85.38-1.01.8l-.42 1.1a1.3 1.3 0 00.18 1.3l.68.9-1.92 1.92-.9-.68a1.3 1.3 0 00-1.3-.18L10 17.1l-1.1-.42a1.3 1.3 0 00-1.3.18l-.9.68-1.92-1.92.68-.9a1.3 1.3 0 00.18-1.3l-.42-1.1a1.18 1.18 0 00-1.01-.8L2.1 11.3V8.58l1.13-.18c.45-.07.85-.38 1.01-.8l.42-1.1a1.3 1.3 0 00-.18-1.3l-.68-.9 1.92-1.92.9.68c.39.3.92.37 1.3.18L10 2.9z"
                />
                <circle cx="10" cy="10" r="2.6" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}

function SectionHeader({ title, count }: { title: string; count: number }) {
  return (
    <div className="sidebar-section-header flex items-center justify-between gap-3">
      <p className="sidebar-overline text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
        {title}
      </p>
      <span className="sidebar-section-count rounded-full border border-[color:var(--border-soft)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--text-secondary)]">
        {count}
      </span>
    </div>
  )
}

function MetricBadge({
  label,
  value,
  compact = false,
}: {
  label: string
  value: number
  compact?: boolean
}) {
  return (
    <div
      className={`sidebar-metric-badge rounded-[14px] border border-[color:var(--border-soft)] text-right ${
        compact ? 'px-2 py-1.5' : 'px-2.5 py-2'
      }`}
    >
      <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[color:var(--text-muted)]">
        {label}
      </p>
      <p
        className={`mt-1 font-semibold text-[color:var(--text-primary)] ${
          compact ? 'text-xs' : 'text-sm'
        }`}
      >
        {value}
      </p>
    </div>
  )
}
