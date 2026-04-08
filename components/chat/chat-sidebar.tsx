import {
  ChatRequestListItem,
  NacomPassMembership,
  NacomPassPreferences,
  PrivateProfileSearchResult,
  SidebarItem,
} from '../../lib/app-types'
import { BrandMark } from '../ui/brand-mark'
import { Avatar } from '../ui/avatar'
import { getProfileName } from '../../lib/profile-utils'
import {
  getActiveNacomPassMembership,
  getNacomPassAppGlowClass,
  getNacomPassAppThemeClass,
  getNacomPassTierRank,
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
    favoritesLabel: string
    favoritesEmpty: string
    existingConversation: string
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
  currentMembership?: NacomPassMembership | null
  currentPreferences?: NacomPassPreferences | null
  directoryItems: SidebarItem[]
  requestItems: ChatRequestListItem[]
  conversationItems: SidebarItem[]
  favoriteItems: SidebarItem[]
  lockedItems: SidebarItem[]
  favoriteConversationIds: string[]
  favoriteActionConversationId: string | null
  lockedItemsCount: number
  lockedProfileIds: string[]
  reopenableProfileIds: string[]
  isLockedSectionUnlocked: boolean
  lockedChatPasswordConfigured: boolean
  currentProfileId: string | null
  selectedProfileId: string | null
  searchValue: string
  onSearchChange: (value: string) => void
  onSelectProfile: (profileId: string) => void
  onOpenLockedProfile: (profileId: string) => void
  onOpenLockedSection: () => void
  onToggleFavoriteConversation?: (conversationId: string) => void
  onSendChatRequest: (profileId: string) => void
  onAcceptRequest: (requestId: string) => void
  onRejectRequest: (requestId: string) => void
  onCancelRequest: (requestId: string) => void
  onOpenMenu: () => void
  onOpenLockedChatsInfo: () => void
  showAdvancedSections?: boolean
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
  currentMembership,
  currentPreferences,
  directoryItems,
  requestItems,
  conversationItems,
  favoriteItems,
  lockedItems,
  favoriteConversationIds,
  favoriteActionConversationId,
  lockedItemsCount,
  lockedProfileIds,
  reopenableProfileIds,
  isLockedSectionUnlocked,
  lockedChatPasswordConfigured,
  currentProfileId,
  selectedProfileId,
  searchValue,
  onSearchChange,
  onSelectProfile,
  onOpenLockedProfile,
  onOpenLockedSection,
  onToggleFavoriteConversation,
  onSendChatRequest,
  onAcceptRequest,
  onRejectRequest,
  onCancelRequest,
  onOpenMenu,
  onOpenLockedChatsInfo,
  showAdvancedSections = true,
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
  const currentRank = getNacomPassTierRank(getActiveNacomPassMembership(currentMembership)?.tier)
  const canUseLockedChats = currentRank >= 2
  const lockedProfileIdSet = new Set(lockedProfileIds)
  const reopenableProfileIdSet = new Set(reopenableProfileIds)
  const searchInputClass =
    'input-field sidebar-search-input min-h-[3rem] rounded-[14px] border-transparent bg-[color:var(--surface-canvas)] px-4 text-[14px] shadow-none'
  const sidebarRowClass = 'sidebar-row block w-full text-left'
  const rowButtonClass = 'conversation-row-button flex w-full items-start gap-3 text-left'
  const rowActionsClass = 'conversation-row-actions mt-3 flex flex-wrap gap-2 pl-[3.5rem]'
  const discoveryEyebrow = language === 'tr' ? 'KEŞİF' : 'DISCOVERY'
  const discoveryTitle =
    language === 'tr' ? 'Yeni bir sohbet için hazırsınız' : 'Ready for a new conversation'
  const discoveryDescription =
    language === 'tr'
      ? 'Listeden bir kişiyi seçin veya kullanıcı adı ile özel arama yapıp yeni bir bağlantı başlatın.'
      : 'Pick someone from the list or use private search with a username to start a new connection.'
  const favoritesSectionHint =
    language === 'tr'
      ? 'Sık döndüğünüz sohbetler için hızlı erişim alanı.'
      : 'A quick access area for the chats you return to most often.'
  const directorySectionHint =
    language === 'tr'
      ? 'Kişiler burada görünür kalır. Sohbeti temizlemek veya silmek kişiyi dizinden kaldırmaz.'
      : 'People stay visible here. Clearing or deleting a chat does not remove them from the directory.'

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
  const lockedChatsTitle = language === 'tr' ? 'Kilitli sohbetler' : 'Locked chats'
  const lockedChatsHint =
    language === 'tr'
      ? 'Premium ve Ultimate üyeler için korumalı sohbet kısayolları.'
      : 'Protected chat shortcuts for Premium and Ultimate members.'
  const lockedChatsEmpty =
    language === 'tr'
      ? 'Henüz kilitli sohbet kısayolu görünmüyor.'
      : 'No locked chat shortcuts yet.'
  const lockedChatsGated =
    language === 'tr'
      ? 'Bu alan Premium ve Ultimate üyeler için açılır.'
      : 'This area unlocks for Premium and Ultimate members.'
  const lockedChatAction = language === 'tr' ? 'Şifre ile aç' : 'Unlock with password'
  const lockedChatUnlocked =
    language === 'tr' ? 'Bu oturumda açık' : 'Unlocked in this session'
  const menuButtonLabel = language === 'tr' ? 'Menüyü aç' : 'Open menu'

  const lockedChatConfigureAction =
    language === 'tr' ? 'Önce parola ayarla' : 'Set password first'
  const protectedContactLabel = language === 'tr' ? 'Korunan kişi' : 'Protected contact'
  const protectedContactHint =
    language === 'tr'
      ? 'Kilitli bir sohbet bu oturumda açılmadan ayrıntılar görünmez.'
      : 'Details stay hidden until locked chats are unlocked in this session.'
  const lockedShellTitle =
    language === 'tr' ? 'Kilitli sohbetlerin korunuyor' : 'Your locked chats are protected'
  const lockedShellDescription =
    language === 'tr'
      ? 'Bu alandaki sohbetler, ortak uygulama parolan girilene kadar gizli kalır.'
      : 'Chats in this area stay hidden until your shared in-app password is entered.'

  return (
    <aside
      className={`premium-panel sidebar-shell flex min-h-0 flex-col overflow-hidden rounded-[30px] ${appThemeClass} ${appGlowClass}`.trim()}
    >
      <div className="sidebar-top-shell shrink-0">
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label={menuButtonLabel}
              title={menuButtonLabel}
              className="sidebar-menu-button inline-flex h-11 w-11 items-center justify-center rounded-[16px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-secondary)]"
            >
              <svg
                viewBox="0 0 20 20"
                className="h-5 w-5 stroke-current"
                fill="none"
                strokeWidth="1.7"
              >
                <path strokeLinecap="round" d="M4 6.2h12" />
                <path strokeLinecap="round" d="M4 10h12" />
                <path strokeLinecap="round" d="M4 13.8h12" />
              </svg>
            </button>
            <BrandMark label={labels.appName} caption={labels.directoryLabel} compact />
          </div>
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
                <MetricBadge
                  label={labels.conversationsLabel}
                  value={summary.conversations}
                  compact
                />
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

      <div className="sidebar-content-scroll soft-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-3">
        <section className="sidebar-section px-1">
          <SectionHeader title={labels.directoryLabel} count={directoryItems.length} />
          <p className="sidebar-section-copy mt-2 px-1 text-xs leading-6 text-[color:var(--text-secondary)]">
            {directorySectionHint}
          </p>
          <div className="mt-3">
            {directoryItems.length > 0 ? (
              <div className="space-y-2">
                {directoryItems.map((item) => {
                  const isProtected =
                    lockedProfileIdSet.has(item.profile.id) && !isLockedSectionUnlocked
                  const hasConversation = Boolean(item.conversation)
                  const canReopenConversation =
                    hasConversation || reopenableProfileIdSet.has(item.profile.id)

                  if (isProtected) {
                    return (
                      <article key={`directory-protected-${item.profile.id}`} className="sidebar-row">
                        <button
                          type="button"
                          onClick={() => onOpenLockedProfile(item.profile.id)}
                          className="conversation-row-shell flex w-full items-start gap-3 px-3 py-3 text-left"
                        >
                          <div className="conversation-row-avatar flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-secondary)]">
                            <svg
                              viewBox="0 0 20 20"
                              className="h-4 w-4 fill-none stroke-current"
                              strokeWidth="1.7"
                              aria-hidden="true"
                            >
                              <path d="M6.9 8.3V6.8a3.1 3.1 0 016.2 0v1.5" strokeLinecap="round" />
                              <rect x="5.1" y="8.3" width="9.8" height="7.3" rx="2.2" />
                            </svg>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[color:var(--text-primary)]">
                                  {protectedContactLabel}
                                </p>
                                <p className="conversation-row-handle mt-0.5 truncate text-[11px] text-[color:var(--text-muted)]">
                                  {language === 'tr' ? 'Bilgiler gizli tutuluyor' : 'Details hidden'}
                                </p>
                              </div>
                              <span className="conversation-row-status conversation-row-status-request">
                                {lockedChatPasswordConfigured
                                  ? lockedChatAction
                                  : lockedChatConfigureAction}
                              </span>
                            </div>

                            <p className="conversation-row-preview pr-2">{protectedContactHint}</p>
                          </div>
                        </button>
                      </article>
                    )
                  }

                  return (
                    <article
                      key={`directory-${item.profile.id}`}
                      className={`sidebar-row ${
                        selectedProfileId === item.profile.id ? 'sidebar-row-selected' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProfile(item.profile.id)}
                        className="conversation-row-shell flex w-full items-start gap-3 px-3 py-3 text-left"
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
                            <span
                              className={`conversation-row-status ${
                                canReopenConversation ? 'conversation-row-status-open' : ''
                              }`}
                            >
                              {canReopenConversation
                                ? labels.existingConversation
                                : language === 'tr'
                                  ? 'Kişi'
                                  : 'Person'}
                            </span>
                          </div>

                          <p className="conversation-row-preview pr-2">
                            {item.lastMessage?.content ||
                              item.profile.bio?.trim() ||
                              `@${item.profile.username}`}
                          </p>
                        </div>
                      </button>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="sidebar-empty-state">
                <p>
                  {language === 'tr'
                    ? 'Dizinde görünür kişi bulunmuyor.'
                    : 'No visible people in your directory.'}
                </p>
              </div>
            )}
          </div>
        </section>

        {showAdvancedSections ? (
          <section className="sidebar-section px-1">
            <SectionHeader title={labels.favoritesLabel} count={favoriteItems.length} />
            <p className="sidebar-section-copy mt-2 px-1 text-xs leading-6 text-[color:var(--text-secondary)]">
              {favoritesSectionHint}
            </p>
            <div className="mt-3">
              <ConversationList
                language={language}
                items={favoriteItems}
                selectedProfileId={selectedProfileId}
                emptyLabel={labels.favoritesEmpty}
                openLabel={labels.existingConversation}
                newLabel={labels.existingConversation}
                onSelect={onSelectProfile}
                avatarUrls={avatarUrls}
                membershipsByUserId={membershipsByUserId}
                favoriteConversationIds={favoriteConversationIds}
                onToggleFavorite={onToggleFavoriteConversation}
                favoriteActionConversationId={favoriteActionConversationId}
              />
            </div>
          </section>
        ) : null}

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
              favoriteConversationIds={favoriteConversationIds}
              onToggleFavorite={showAdvancedSections ? onToggleFavoriteConversation : undefined}
              favoriteActionConversationId={favoriteActionConversationId}
            />
          </div>
        </section>

        {showAdvancedSections ? (
          <section className="sidebar-section px-1">
            <SectionHeader title={lockedChatsTitle} count={canUseLockedChats ? lockedItemsCount : 0} />
            <p className="sidebar-section-copy mt-2 px-1 text-xs leading-6 text-[color:var(--text-secondary)]">
              {lockedChatsHint}
            </p>
            <div className="mt-3">
              {canUseLockedChats ? (
                lockedItemsCount > 0 ? (
                  isLockedSectionUnlocked ? (
                    <ConversationList
                      language={language}
                      items={lockedItems}
                      selectedProfileId={selectedProfileId}
                      emptyLabel={lockedChatsEmpty}
                      openLabel={lockedChatUnlocked}
                      newLabel={lockedChatUnlocked}
                      onSelect={onSelectProfile}
                      avatarUrls={avatarUrls}
                      membershipsByUserId={membershipsByUserId}
                      favoriteConversationIds={favoriteConversationIds}
                      onToggleFavorite={onToggleFavoriteConversation}
                      favoriteActionConversationId={favoriteActionConversationId}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenLockedSection}
                      className="sidebar-locked-gate w-full rounded-[20px] border border-[color:var(--border-soft)] px-4 py-4 text-left"
                    >
                      <p className="text-sm font-semibold text-[color:var(--text-primary)]">
                        {lockedShellTitle}
                      </p>
                      <p className="mt-2 text-xs leading-6 text-[color:var(--text-secondary)]">
                        {lockedShellDescription}
                      </p>
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-muted)]">
                          {lockedItemsCount}
                        </span>
                        <span className="conversation-row-status conversation-row-status-request">
                          {lockedChatPasswordConfigured
                            ? lockedChatAction
                            : lockedChatConfigureAction}
                        </span>
                      </div>
                    </button>
                  )
                ) : (
                  <div className="sidebar-empty-state">
                    <p>{lockedChatsEmpty}</p>
                  </div>
                )
              ) : (
                <button
                  type="button"
                  onClick={onOpenLockedChatsInfo}
                  className="sidebar-locked-gate w-full rounded-[20px] border border-[color:var(--border-soft)] px-4 py-4 text-left"
                >
                  <p className="text-sm font-semibold text-[color:var(--text-primary)]">
                    {lockedChatsTitle}
                  </p>
                  <p className="mt-2 text-xs leading-6 text-[color:var(--text-secondary)]">
                    {lockedChatsGated}
                  </p>
                </button>
              )}
            </div>
          </section>
        ) : null}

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
                  {(() => {
                    const isProtectedSearchResult =
                      privateSearchResult.conversation &&
                      lockedProfileIdSet.has(privateSearchResult.profile.id) &&
                      !isLockedSectionUnlocked
                    const canReopenConversation =
                      Boolean(privateSearchResult.conversation) ||
                      reopenableProfileIdSet.has(privateSearchResult.profile.id)

                    return (
                  <button
                    type="button"
                    onClick={() =>
                      isProtectedSearchResult
                        ? onOpenLockedProfile(privateSearchResult.profile.id)
                        : onSelectProfile(privateSearchResult.profile.id)
                    }
                    className={rowButtonClass}
                  >
                    {isProtectedSearchResult ? (
                      <>
                        <div className="conversation-row-avatar flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-secondary)]">
                          <svg
                            viewBox="0 0 20 20"
                            className="h-4 w-4 fill-none stroke-current"
                            strokeWidth="1.7"
                            aria-hidden="true"
                          >
                            <path d="M6.9 8.3V6.8a3.1 3.1 0 016.2 0v1.5" strokeLinecap="round" />
                            <rect x="5.1" y="8.3" width="9.8" height="7.3" rx="2.2" />
                          </svg>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[color:var(--text-primary)]">
                                {protectedContactLabel}
                              </p>
                              <p className="conversation-row-handle mt-0.5 truncate text-[11px] text-[color:var(--text-muted)]">
                                {language === 'tr' ? 'Bilgiler gizli tutuluyor' : 'Details hidden'}
                              </p>
                            </div>
                            <span className="conversation-row-status conversation-row-status-open conversation-row-status-request">
                              {lockedChatPasswordConfigured
                                ? lockedChatAction
                                : lockedChatConfigureAction}
                            </span>
                          </div>

                          <p className="conversation-row-preview pr-2">{protectedContactHint}</p>
                        </div>
                      </>
                    ) : (
                      <>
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
                              {canReopenConversation
                                ? labels.existingConversation
                                : labels.privateSearchResult}
                            </span>
                          </div>

                          <p className="conversation-row-preview pr-2">
                            {canReopenConversation
                              ? labels.existingConversation
                              : privateSearchRequest?.target_id === currentProfileId
                                ? labels.requestIncomingHint
                                : privateSearchRequest
                                  ? labels.requestOutgoingHint
                                  : labels.privateSearchLocked}
                          </p>
                        </div>
                      </>
                    )}
                  </button>
                    )
                  })()}

                  {!reopenableProfileIdSet.has(privateSearchResult.profile.id) &&
                  !privateSearchResult.conversation ? (
                    <div className={rowActionsClass}>
                      {privateSearchRequest &&
                      privateSearchRequest.target_id === privateSearchResult.profile.id ? (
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
