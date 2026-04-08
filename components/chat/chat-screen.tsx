'use client'

import {
  type UIEvent,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { RealtimeChannel, User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import {
  ChatRequestListItem,
  ChatRequest,
  Conversation,
  ConversationMessage,
  ConversationPreference,
  ConversationParticipant,
  LockedChatPasswordState,
  NacomPassAppSurfaceEffect,
  NacomPassFontStyle,
  NacomPassMembership,
  NacomPassPreferences,
  NacomPassProfileBackgroundStyle,
  PrivateProfileSearchResult,
  Profile,
  SidebarItem,
  ThemeMode,
} from '../../lib/app-types'
import {
  createAvatarUrl,
  ensureProfileRow,
  getProfileName,
  resolveAvailableUsername,
} from '../../lib/profile-utils'
import { normalizeErrorMessage } from '../../lib/error-utils'
import {
  getActiveNacomPassMembership,
  getNacomPassAppGlowClass,
  getNacomPassAppThemeClass,
  getNacomPassTierRank,
} from '../../lib/nacom-pass'
import { getTranslation } from '../../lib/translations'
import { useAppPreferences } from '../providers/app-preferences-provider'
import { ChatSidebar } from './chat-sidebar'
import { ChatHeader } from './chat-header'
import { MessageList } from './message-list'
import { Composer } from './composer'
import { SettingsPanel } from './settings-panel'
import { NacomPassModal } from './nacom-pass-modal'
import { NoticeBanner } from '../ui/notice-banner'
import { ToastItem, ToastStack } from '../ui/toast-stack'
import { Avatar } from '../ui/avatar'
import { BrandMark } from '../ui/brand-mark'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'

const MAX_AVATAR_SIZE = 5 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
])

const avatarExtensionByType: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

type NoticeState = {
  message: string
  tone: 'success' | 'error' | 'info'
}

type MobileView = 'inbox' | 'thread'
type SettingsSectionView = 'profile' | 'appearance' | 'identity' | 'session'
type LockedChatsAvailabilityState = 'available' | 'grace' | 'expired'

const MESSAGE_RECONCILIATION_WINDOW_MS = 15_000
const CHAT_RESCUE_MODE = true
const CHAT_RESCUE_DISABLE_ADVANCED_FEATURES = CHAT_RESCUE_MODE

function parseConversationMessage(row: unknown): ConversationMessage | null {
  if (!row || typeof row !== 'object') {
    return null
  }

  const candidate = row as Record<string, unknown>

  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.conversation_id !== 'string' ||
    typeof candidate.content !== 'string' ||
    typeof candidate.created_at !== 'string'
  ) {
    return null
  }

  return {
    id: candidate.id,
    conversation_id: candidate.conversation_id,
    sender_id: typeof candidate.sender_id === 'string' ? candidate.sender_id : null,
    message_type: candidate.message_type === 'system' ? 'system' : 'text',
    content: candidate.content,
    created_at: candidate.created_at,
    deleted_at: typeof candidate.deleted_at === 'string' ? candidate.deleted_at : null,
    client_id: typeof candidate.client_id === 'string' ? candidate.client_id : undefined,
    client_created_at:
      typeof candidate.client_created_at === 'string' ? candidate.client_created_at : undefined,
  }
}

function parseMessageId(row: unknown) {
  if (!row || typeof row !== 'object') {
    return null
  }

  const candidate = row as Record<string, unknown>
  return typeof candidate.id === 'string' ? candidate.id : null
}

function getMessageTimestampValue(message: ConversationMessage) {
  const timestamp = new Date(message.created_at).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

function getTimestampValue(timestamp: string | null | undefined) {
  if (!timestamp) {
    return 0
  }

  const value = new Date(timestamp).getTime()
  return Number.isNaN(value) ? 0 : value
}

function getStableMessageTimestampValue(message: ConversationMessage) {
  const stableTimestamp = new Date(message.client_created_at ?? message.created_at).getTime()
  return Number.isNaN(stableTimestamp) ? 0 : stableTimestamp
}

function isThreadNearBottom(container: HTMLDivElement, threshold = 120) {
  return container.scrollHeight - container.scrollTop - container.clientHeight <= threshold
}

function sortConversationMessages(items: ConversationMessage[]) {
  return [...items].sort((left, right) => {
    const timeDifference =
      getStableMessageTimestampValue(left) - getStableMessageTimestampValue(right)

    if (timeDifference !== 0) {
      return timeDifference
    }

    return left.id.localeCompare(right.id)
  })
}

function matchesOptimisticMessage(
  optimisticMessage: ConversationMessage,
  incomingMessage: ConversationMessage
) {
  if (optimisticMessage.delivery_state !== 'pending') {
    return false
  }

  if (
    optimisticMessage.conversation_id !== incomingMessage.conversation_id ||
    optimisticMessage.sender_id !== incomingMessage.sender_id ||
    optimisticMessage.content !== incomingMessage.content
  ) {
    return false
  }

  return (
    Math.abs(
      getMessageTimestampValue(optimisticMessage) - getMessageTimestampValue(incomingMessage)
    ) <= MESSAGE_RECONCILIATION_WINDOW_MS
  )
}

export function ChatScreen() {
  const router = useRouter()
  const { language, setLanguage, theme, setTheme } = useAppPreferences()
  const text = getTranslation(language)
  const threadScrollRef = useRef<HTMLDivElement | null>(null)
  const previousConversationIdRef = useRef<string | null>(null)
  const previousMessageCountRef = useRef(0)
  const isComposerFocusedRef = useRef(false)
  const isThreadNearBottomRef = useRef(true)
  const pendingOwnMessageScrollRef = useRef(false)
  const pendingReadReceiptRef = useRef<Record<string, string>>({})

  const [user, setUser] = useState<User | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [participants, setParticipants] = useState<ConversationParticipant[]>([])
  const [conversationPreferences, setConversationPreferences] = useState<ConversationPreference[]>(
    []
  )
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [chatRequests, setChatRequests] = useState<ChatRequest[]>([])
  const [nacomPassMemberships, setNacomPassMemberships] = useState<NacomPassMembership[]>([])
  const [nacomPassPreferences, setNacomPassPreferences] = useState<NacomPassPreferences[]>([])
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string | null>>({})
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [searchValue, setSearchValue] = useState('')
  const [privateSearchValue, setPrivateSearchValue] = useState('')
  const [privateSearchResult, setPrivateSearchResult] =
    useState<PrivateProfileSearchResult | null>(null)
  const [privateSearchMessage, setPrivateSearchMessage] = useState('')
  const [isPrivateSearchLoading, setIsPrivateSearchLoading] = useState(false)
  const [requestActionKey, setRequestActionKey] = useState<string | null>(null)
  const [composerValue, setComposerValue] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [isClearingConversation, setIsClearingConversation] = useState(false)
  const [isDeletingConversation, setIsDeletingConversation] = useState(false)
  const [favoriteActionConversationId, setFavoriteActionConversationId] = useState<string | null>(
    null
  )
  const [lockActionConversationId, setLockActionConversationId] = useState<string | null>(null)
  const [pendingConversationProfileId, setPendingConversationProfileId] = useState<string | null>(
    null
  )
  const [activeThreadBinding, setActiveThreadBinding] = useState<{
    profileId: string
    conversationId: string
  } | null>(null)
  const [isAppMenuOpen, setIsAppMenuOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isNacomPassOpen, setIsNacomPassOpen] = useState(false)
  const [settingsInitialSection, setSettingsInitialSection] =
    useState<SettingsSectionView>('appearance')
  const [lockedChatTargetProfileId, setLockedChatTargetProfileId] = useState<string | null>(null)
  const [isLockedChatAccessModalOpen, setIsLockedChatAccessModalOpen] = useState(false)
  const [lockedChatPassword, setLockedChatPassword] = useState('')
  const [lockedChatNotice, setLockedChatNotice] = useState<NoticeState | null>(null)
  const [lockedChatPasswordConfigured, setLockedChatPasswordConfigured] = useState(false)
  const [isLockedSectionUnlocked, setIsLockedSectionUnlocked] = useState(false)
  const [isSavingLockedChatPassword, setIsSavingLockedChatPassword] = useState(false)
  const [isResolvingLockedChatsDowngrade, setIsResolvingLockedChatsDowngrade] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [isIdentityLoading, setIsIdentityLoading] = useState(false)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isSavingNacomPassPreferences, setIsSavingNacomPassPreferences] = useState(false)
  const [isRedeemingNacomPassCode, setIsRedeemingNacomPassCode] = useState(false)
  const [chatNotice, setChatNotice] = useState<NoticeState | null>(null)
  const [settingsNotice, setSettingsNotice] = useState<NoticeState | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [mobileView, setMobileView] = useState<MobileView>('inbox')

  const conversationActionsLabel =
    language === 'tr' ? 'Sohbet işlemleri' : 'Conversation actions'
  const clearConversationLabel = language === 'tr' ? 'Sohbeti temizle' : 'Clear chat'
  const clearingConversationLabel = language === 'tr' ? 'Temizleniyor...' : 'Clearing...'
  const deleteConversationLabel = 'Sohbeti sil'
  const addFavoriteLabel = language === 'tr' ? 'Favorilere ekle' : 'Add to favorites'
  const removeFavoriteLabel = language === 'tr' ? 'Favorilerden çıkar' : 'Remove from favorites'
  const moveToLockedChatsLabel =
    language === 'tr' ? 'Kilitli sohbetlere taşı' : 'Move to locked chats'
  const removeFromLockedChatsLabel =
    language === 'tr' ? 'Kilitli sohbetlerden çıkar' : 'Remove from locked chats'
  const deletingConversationLabel = language === 'tr' ? 'Siliniyor...' : 'Deleting...'
  const closeConversationLabel = language === 'tr' ? 'Sohbeti kapat' : 'Close chat'
  const menuProfileLabel = language === 'tr' ? 'Profil' : 'Profile'
  const menuSettingsLabel = language === 'tr' ? 'Ayarlar' : 'Settings'
  const menuPassLabel = 'Nacom Pass'
  const menuPanelTitle = language === 'tr' ? 'Nacom menüsü' : 'Nacom menu'
  const menuPanelSubtitle =
    language === 'tr'
      ? 'Profil, ayarlar ve premium geçişleri tek bir merkezden yönetin.'
      : 'Manage profile, settings, and premium destinations from one place.'
  const lockedModalTitle =
    language === 'tr' ? 'Kilitli sohbetlere eriş' : 'Access locked chats'
  const lockedModalDescription =
    language === 'tr'
      ? 'Bu parola yalnızca uygulama içindeki kilitli sohbet alanını açar. Hesap şifresi veya Google girişinin yerine geçmez.'
      : 'This password only unlocks the locked chats area inside the app. It does not replace your account password or Google sign-in.'
  const lockedModalPlaceholder =
    language === 'tr' ? 'Parola girin' : 'Enter password'
  const lockedModalUnlockLabel = language === 'tr' ? 'Kilidi aç' : 'Unlock'
  const lockedModalCancelLabel = language === 'tr' ? 'Vazgeç' : 'Cancel'

  const clearConversationConfirmCopy =
    language === 'tr'
      ? 'Bu işlem yalnızca senin sohbet görünümünü temizler. Mesajlar diğer kişiler için silinmez ve global olarak kaldırılmaz. Kişi people/directory alanında görünür kalır.'
      : 'This only clears the chat history in your view. Messages are not deleted for other people and nothing is removed globally. The person remains visible in the people/directory area.'
  const clearConversationSuccessCopy =
    language === 'tr'
      ? 'Sohbet görünümün temizlendi. Mesajlar diğer kişiler için silinmedi.'
      : 'Your chat view was cleared. Messages were not deleted for anyone else.'
  const deleteConversationConfirmCopy =
    language === 'tr'
      ? 'Bu işlem sohbeti sohbet listenden kaldırır. Kişi people/directory alanında görünür kalır.'
      : 'This removes the chat from your chat list. The person remains visible in the people/directory area.'
  const deleteConversationSuccessCopy =
    language === 'tr'
      ? 'Sohbet listenizden kaldırıldı.'
      : 'The chat was removed from your list.'
  const lockedChatPasswordInvalidMessage =
    language === 'tr'
      ? 'Lütfen en az 6 karakterlik ortak parolanı gir.'
      : 'Enter your shared password with at least 6 characters.'
  const lockedChatPasswordMissingMessage =
    language === 'tr'
      ? 'Kilitli sohbetler için önce ortak erişim parolasını ayarlamalısın.'
      : 'Set a shared access password before using locked chats.'
  const lockedChatsPremiumMessage =
    language === 'tr'
      ? 'Kilitli sohbetler Premium ve Ultimate üyeler için kullanılabilir.'
      : 'Locked chats are available for Premium and Ultimate members.'
  const lockedChatsGraceMessage =
    language === 'tr'
      ? 'Kilitli sohbetlerin korunuyor. Devam etmek için üyeliğini 1 gün içinde yeniden etkinleştirmen gerekiyor.'
      : 'Your locked chats are still protected. Reactivate your membership within 1 day to continue.'
  const lockedChatsExpiredTitle =
    language === 'tr' ? 'Kilitli sohbetlerini düzenle' : 'Resolve your locked chats'
  const lockedChatsExpiredDescription =
    language === 'tr'
      ? 'Nacom Pass erişimin sona erdiği için kilitli sohbetlerini düzenlemen gerekiyor. Nasıl devam etmek istediğini seç.'
      : 'Your Nacom Pass access has ended, so your locked chats need a decision before you continue.'
  const lockedChatsExpiredKeepSetupLabel =
    language === 'tr'
      ? 'Kilit korumasını kaldır ve sohbetleri normal kullan'
      : 'Remove lock protection and continue using chats normally'
  const lockedChatsExpiredRemoveSetupLabel =
    language === 'tr'
      ? 'Kilit ayarlarını tamamen kaldır ve devam et'
      : 'Remove lock protection setup and continue'

  const deferredSearchValue = useDeferredValue(searchValue)

  const myProfile = useMemo(
    () => profiles.find((profile) => profile.id === user?.id) ?? null,
    [profiles, user?.id]
  )
  const currentProfileId = myProfile?.id ?? null
  const welcomeName = useMemo(() => {
    const fallbackName = text.common.appName
    const resolvedName = myProfile ? getProfileName(myProfile).trim() : fallbackName
    const [firstName] = resolvedName.split(/\s+/)
    return firstName || resolvedName || fallbackName
  }, [myProfile, text.common.appName])
  const emptyChatState = useMemo(
    () => ({
      title:
        language === 'tr'
          ? `${welcomeName}, sohbet merkezine hoş geldin`
          : `Welcome back, ${welcomeName}`,
      description:
        language === 'tr'
          ? 'Sol panelden bir kişiyi açtığınızda sohbet alanı canlı şekilde görünür. Favorilere dönün, özel arama yapın veya güvenli kısayolları kullanın.'
          : 'Pick a chat from the sidebar or use private search to start a new connection.',
      hint:
        language === 'tr'
          ? 'Bir kişi seçin ya da soldaki keşif alanından yeni bir konuşma başlatın.'
          : 'Select a chat or start a new conversation.',
    }),
    [language, welcomeName]
  )

  const otherProfiles = useMemo(
    () => profiles.filter((profile) => profile.id !== currentProfileId),
    [currentProfileId, profiles]
  )

  const profileMap = useMemo(() => new Map(profiles.map((profile) => [profile.id, profile])), [
    profiles,
  ])
  const nacomPassMembershipMap = useMemo(
    () => new Map(nacomPassMemberships.map((membership) => [membership.user_id, membership])),
    [nacomPassMemberships]
  )
  const nacomPassPreferencesMap = useMemo(
    () => new Map(nacomPassPreferences.map((preference) => [preference.user_id, preference])),
    [nacomPassPreferences]
  )
  const membershipsByUserId = useMemo(
    () =>
      Object.fromEntries(
        Array.from(nacomPassMembershipMap.entries()).map(([userId, membership]) => [
          userId,
          membership,
        ])
      ) as Record<string, NacomPassMembership | null>,
    [nacomPassMembershipMap]
  )
  const myNacomPassMembership = currentProfileId
    ? nacomPassMembershipMap.get(currentProfileId) ?? null
    : null
  const myNacomPassPreferences = currentProfileId
    ? nacomPassPreferencesMap.get(currentProfileId) ?? null
    : null
  const myMembershipRank = getNacomPassTierRank(
    getActiveNacomPassMembership(myNacomPassMembership)?.tier
  )
  const myAppThemeClass = getNacomPassAppThemeClass(
    myNacomPassMembership,
    myNacomPassPreferences
  )
  const myAppGlowClass = getNacomPassAppGlowClass(
    myNacomPassMembership,
    myNacomPassPreferences
  )
  const conversationPreferenceMap = useMemo(
    () => new Map(conversationPreferences.map((preference) => [preference.conversation_id, preference])),
    [conversationPreferences]
  )
  const myConversationParticipantMap = useMemo(
    () =>
      new Map(
        participants
          .filter((participant) => participant.user_id === currentProfileId)
          .map((participant) => [participant.conversation_id, participant])
      ),
    [currentProfileId, participants]
  )
  const refreshTimeoutRef = useRef<number | null>(null)
  const conversationIds = useMemo(() => conversations.map((conversation) => conversation.id), [
    conversations,
  ])
  const conversationIdsKey = useMemo(
    () => [...conversationIds].sort().join(','),
    [conversationIds]
  )
  const conversationIdSet = useMemo(() => new Set(conversationIds), [conversationIds])

  const messagesByConversation = useMemo(() => {
    const grouped = new Map<string, ConversationMessage[]>()

    for (const message of messages) {
      const existing = grouped.get(message.conversation_id)

      if (existing) {
        existing.push(message)
      } else {
        grouped.set(message.conversation_id, [message])
      }
    }

    return grouped
  }, [messages])
  const visibleMessagesByConversation = useMemo(() => {
    if (CHAT_RESCUE_MODE) {
      return messagesByConversation
    }

    const grouped = new Map<string, ConversationMessage[]>()

    for (const [conversationId, conversationMessages] of messagesByConversation.entries()) {
      const clearedAtValue = getTimestampValue(
        myConversationParticipantMap.get(conversationId)?.cleared_at
      )

      grouped.set(
        conversationId,
        clearedAtValue > 0
          ? conversationMessages.filter(
              (message) => getMessageTimestampValue(message) > clearedAtValue
            )
          : conversationMessages
      )
    }

    return grouped
  }, [messagesByConversation, myConversationParticipantMap])

  const directConversationByProfile = useMemo(() => {
    const map = new Map<string, Conversation>()

    for (const conversation of conversations) {
      if (conversation.kind !== 'direct') continue

      const otherParticipant = participants.find(
        (participant) =>
          participant.conversation_id === conversation.id &&
          participant.user_id !== currentProfileId &&
          participant.left_at === null
      )

      if (otherParticipant) {
        map.set(otherParticipant.user_id, conversation)
      }
    }

    return map
  }, [conversations, currentProfileId, participants])
  const conversationById = useMemo(
    () => new Map(conversations.map((conversation) => [conversation.id, conversation])),
    [conversations]
  )

  const sidebarItems = useMemo<SidebarItem[]>(
    () =>
      otherProfiles.map((profile) => {
        const conversation = directConversationByProfile.get(profile.id) ?? null
        const lastMessage = conversation
          ? (visibleMessagesByConversation.get(conversation.id) ?? []).slice(-1)[0] ?? null
          : null

        return { profile, conversation, lastMessage }
      }),
    [directConversationByProfile, otherProfiles, visibleMessagesByConversation]
  )

  const acceptedRelationshipProfileIdSet = useMemo(() => {
    const profileIds = new Set<string>()

    for (const request of chatRequests) {
      if (request.status !== 'accepted') {
        continue
      }

      const relatedProfileId =
        request.requester_id === currentProfileId ? request.target_id : request.requester_id

      if (relatedProfileId) {
        profileIds.add(relatedProfileId)
      }
    }

    return profileIds
  }, [chatRequests, currentProfileId])

  const reusableRelationshipProfileIdSet = useMemo(() => {
    const profileIds = new Set<string>(Array.from(directConversationByProfile.keys()))

    for (const profileId of acceptedRelationshipProfileIdSet) {
      profileIds.add(profileId)
    }

    return profileIds
  }, [acceptedRelationshipProfileIdSet, directConversationByProfile])

  const pendingRequestMap = useMemo(() => {
    const nextMap = new Map<string, ChatRequest>()

    for (const request of chatRequests) {
      if (request.status !== 'pending') {
        continue
      }

      const relatedProfileId =
        request.requester_id === currentProfileId ? request.target_id : request.requester_id

      if (!relatedProfileId || reusableRelationshipProfileIdSet.has(relatedProfileId)) {
        continue
      }

      if (!nextMap.has(relatedProfileId)) {
        nextMap.set(relatedProfileId, request)
      }
    }

    return nextMap
  }, [chatRequests, currentProfileId, reusableRelationshipProfileIdSet])

  const findPendingRequestForProfile = useCallback(
    (profileId: string) => pendingRequestMap.get(profileId) ?? null,
    [pendingRequestMap]
  )

  const getPrivateSearchStateMessage = useCallback(
    ({
      pendingRequest,
      canReuseConversation,
      conversation,
    }: {
      pendingRequest: ChatRequest | null
      canReuseConversation: boolean
      conversation: Conversation | null
    }) => {
      if (conversation || canReuseConversation) {
        return text.chat.existingConversation
      }

      if (pendingRequest?.target_id === currentProfileId) {
        return text.chat.requestIncomingHint
      }

      if (pendingRequest) {
        return text.chat.requestOutgoingHint
      }

      return text.chat.privateSearchLocked
    },
    [
      currentProfileId,
      text.chat.existingConversation,
      text.chat.privateSearchLocked,
      text.chat.requestIncomingHint,
      text.chat.requestOutgoingHint,
    ]
  )

  const pendingRequestItems = useMemo<ChatRequestListItem[]>(
    () =>
      chatRequests
        .filter((request) => request.status === 'pending')
        .map((request) => {
          const profileId =
            request.requester_id === currentProfileId ? request.target_id : request.requester_id
          const profile = profileMap.get(profileId)

          if (!profile || reusableRelationshipProfileIdSet.has(profile.id)) {
            return null
          }

          return {
            request,
            profile,
            direction: request.target_id === currentProfileId ? 'incoming' : 'outgoing',
          } satisfies ChatRequestListItem
        })
        .filter((item): item is ChatRequestListItem => item !== null),
    [chatRequests, currentProfileId, profileMap, reusableRelationshipProfileIdSet]
  )

  const resolvedPrivateSearchResult = useMemo<PrivateProfileSearchResult | null>(() => {
    if (!privateSearchResult) return null

    const conversation =
      directConversationByProfile.get(privateSearchResult.profile.id) ??
      privateSearchResult.conversation ??
      null
    const request = findPendingRequestForProfile(privateSearchResult.profile.id) ?? null

    return {
      profile: privateSearchResult.profile,
      request,
      conversation,
    }
  }, [directConversationByProfile, findPendingRequestForProfile, privateSearchResult])

  const sortSidebarItems = useCallback(
    (left: SidebarItem, right: SidebarItem) => {
      const leftTime = left.lastMessage?.created_at ?? left.profile.last_seen_at ?? ''
      const rightTime = right.lastMessage?.created_at ?? right.profile.last_seen_at ?? ''

      if (leftTime && rightTime && leftTime !== rightTime) {
        return new Date(rightTime).getTime() - new Date(leftTime).getTime()
      }

      return getProfileName(left.profile).localeCompare(getProfileName(right.profile), language)
    },
    [language]
  )
  const directoryItems = useMemo(
    () => [...sidebarItems].sort(sortSidebarItems),
    [sidebarItems, sortSidebarItems]
  )
  const conversationItems = useMemo(
    () => directoryItems.filter((item) => item.conversation),
    [directoryItems]
  )
  const favoriteConversationIdSet = useMemo(
    () =>
      CHAT_RESCUE_DISABLE_ADVANCED_FEATURES
        ? new Set<string>()
        : new Set(
            conversationPreferences
              .filter((preference) => preference.is_favorite)
              .map((preference) => preference.conversation_id)
          ),
    [conversationPreferences]
  )
  const lockedConversationIdSet = useMemo(
    () =>
      CHAT_RESCUE_DISABLE_ADVANCED_FEATURES
        ? new Set<string>()
        : new Set(
            conversationPreferences
              .filter((preference) => preference.is_locked)
              .map((preference) => preference.conversation_id)
          ),
    [conversationPreferences]
  )
  const lockedProfileIdSet = useMemo(
    () =>
      new Set(
        conversationItems
          .filter(
            (item) => item.conversation && lockedConversationIdSet.has(item.conversation.id)
          )
          .map((item) => item.profile.id)
      ),
    [conversationItems, lockedConversationIdSet]
  )

  const searchQuery = deferredSearchValue.trim().toLowerCase()
  const hasActiveSearch = searchQuery.length > 0

  const matchesSearch = useCallback(
    (item: SidebarItem) => {
      if (!searchQuery) return true

      if (lockedProfileIdSet.has(item.profile.id) && !isLockedSectionUnlocked) {
        return false
      }

      const name = getProfileName(item.profile).toLowerCase()
      const username = item.profile.username.toLowerCase()
      const bio = item.profile.bio?.toLowerCase() ?? ''

      return name.includes(searchQuery) || username.includes(searchQuery) || bio.includes(searchQuery)
    },
    [isLockedSectionUnlocked, lockedProfileIdSet, searchQuery]
  )

  const filteredDirectoryItems = useMemo(
    () => directoryItems.filter(matchesSearch),
    [directoryItems, matchesSearch]
  )
  const filteredConversationItems = useMemo(
    () => conversationItems.filter(matchesSearch),
    [conversationItems, matchesSearch]
  )
  const favoriteItems = useMemo(
    () =>
      filteredConversationItems.filter(
        (item) =>
          item.conversation &&
          favoriteConversationIdSet.has(item.conversation.id) &&
          !lockedConversationIdSet.has(item.conversation.id)
      ),
    [favoriteConversationIdSet, filteredConversationItems, lockedConversationIdSet]
  )
  const favoriteProfileIds = useMemo(
    () => new Set(favoriteItems.map((item) => item.profile.id)),
    [favoriteItems]
  )
  const sidebarConversationItems = useMemo(
    () =>
      filteredConversationItems.filter(
        (item) =>
          item.conversation &&
          !favoriteProfileIds.has(item.profile.id) &&
          !lockedConversationIdSet.has(item.conversation.id)
      ),
    [favoriteProfileIds, filteredConversationItems, lockedConversationIdSet]
  )
  const lockedConversationItems = useMemo(
    () =>
      conversationItems.filter(
        (item) => item.conversation && lockedConversationIdSet.has(item.conversation.id)
      ),
    [conversationItems, lockedConversationIdSet]
  )
  const filteredLockedConversationItems = useMemo(
    () =>
      isLockedSectionUnlocked
        ? lockedConversationItems.filter(matchesSearch)
        : lockedConversationItems,
    [isLockedSectionUnlocked, lockedConversationItems, matchesSearch]
  )

  const selectedProfile = useMemo(
    () => (selectedProfileId ? profileMap.get(selectedProfileId) ?? null : null),
    [profileMap, selectedProfileId]
  )
  const directProfileIdByConversationId = useMemo(() => {
    const map = new Map<string, string>()

    for (const [profileId, conversation] of directConversationByProfile.entries()) {
      map.set(conversation.id, profileId)
    }

    return map
  }, [directConversationByProfile])
  const resolvedConversationModel = useMemo(() => {
    if (!selectedProfile) {
      return {
        profile: null,
        conversation: null,
        conversationId: null,
        pendingRequest: null,
      }
    }

    const directConversation = directConversationByProfile.get(selectedProfile.id) ?? null
    const boundConversationId =
      activeThreadBinding?.profileId === selectedProfile.id
        ? activeThreadBinding.conversationId
        : null
    const activeConversationForSelectedProfile =
      activeConversationId &&
      (directProfileIdByConversationId.get(activeConversationId) === selectedProfile.id ||
        boundConversationId === activeConversationId)
        ? conversationById.get(activeConversationId) ?? null
        : null
    const boundConversation = boundConversationId
      ? conversationById.get(boundConversationId) ?? null
      : null
    const conversation = directConversation ?? activeConversationForSelectedProfile ?? boundConversation
    const conversationId = conversation?.id ?? boundConversationId ?? null

    return {
      profile: selectedProfile,
      conversation,
      conversationId,
      pendingRequest: findPendingRequestForProfile(selectedProfile.id) ?? null,
    }
  }, [
    activeConversationId,
    activeThreadBinding,
    conversationById,
    directConversationByProfile,
    directProfileIdByConversationId,
    findPendingRequestForProfile,
    selectedProfile,
  ])
  const selectedConversation = resolvedConversationModel.conversation
  const resolvedConversation = resolvedConversationModel.conversation
  const resolvedConversationId = resolvedConversationModel.conversationId
  const activeThreadConversationId = resolvedConversationId
  const hasResolvedConversation = Boolean(resolvedConversationId)
  const hasActiveConversation = hasResolvedConversation
  const selectedConversationPreference = useMemo(
    () =>
      resolvedConversationId ? conversationPreferenceMap.get(resolvedConversationId) ?? null : null,
    [conversationPreferenceMap, resolvedConversationId]
  )
  const selectedConversationIsFavorite = Boolean(selectedConversationPreference?.is_favorite)
  const selectedConversationIsLocked = Boolean(selectedConversationPreference?.is_locked)
  const lockedChatsAvailabilityState = useMemo<LockedChatsAvailabilityState>(() => {
    if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
      return 'available'
    }

    if (lockedConversationItems.length === 0 || myMembershipRank >= 2) {
      return 'available'
    }

    const membershipUpdatedAtValue = getTimestampValue(myNacomPassMembership?.updated_at)

    if (membershipUpdatedAtValue === 0) {
      return 'expired'
    }

    const graceDeadline = membershipUpdatedAtValue + 24 * 60 * 60 * 1000
    return Date.now() < graceDeadline ? 'grace' : 'expired'
  }, [lockedConversationItems.length, myMembershipRank, myNacomPassMembership?.updated_at])

  const selectedPendingRequest = resolvedConversationModel.pendingRequest

  const selectedMessages = useMemo(() => {
    if (!activeThreadConversationId) {
      return []
    }

    const visibleMessages = visibleMessagesByConversation.get(activeThreadConversationId) ?? []

    if (visibleMessages.length > 0 || !CHAT_RESCUE_MODE) {
      return visibleMessages
    }

    return messagesByConversation.get(activeThreadConversationId) ?? []
  }, [activeThreadConversationId, messagesByConversation, visibleMessagesByConversation])
  const isOpeningSelectedConversation =
    pendingConversationProfileId === selectedProfile?.id && !hasActiveConversation
  const selectedConversationParticipants = useMemo(() => {
    if (!activeThreadConversationId) return []

    return participants.filter(
      (participant) =>
        participant.conversation_id === activeThreadConversationId && participant.left_at === null
    )
  }, [activeThreadConversationId, participants])
  const mySelectedConversationParticipant = useMemo(
    () =>
      selectedConversationParticipants.find((participant) => participant.user_id === currentProfileId) ??
      null,
    [currentProfileId, selectedConversationParticipants]
  )
  const selectedOtherConversationParticipant = useMemo(
    () =>
      selectedConversationParticipants.find((participant) => participant.user_id !== currentProfileId) ??
      null,
    [currentProfileId, selectedConversationParticipants]
  )
  const selectedOutgoingMessageStatuses = useMemo(() => {
    const derivedStatuses: Record<
      string,
      'sending' | 'failed' | 'sent' | 'delivered' | 'seen'
    > = {}
    const isDirectConversation = resolvedConversation?.kind === 'direct'
    const otherParticipantReadAtValue = getTimestampValue(
      selectedOtherConversationParticipant?.last_read_at
    )

    for (const message of selectedMessages) {
      if (message.sender_id !== currentProfileId) {
        continue
      }

      if (message.delivery_state === 'pending') {
        derivedStatuses[message.id] = 'sending'
        continue
      }

      if (message.delivery_state === 'failed') {
        derivedStatuses[message.id] = 'failed'
        continue
      }

      if (!isDirectConversation || !selectedOtherConversationParticipant) {
        derivedStatuses[message.id] = 'sent'
        continue
      }

      derivedStatuses[message.id] =
        otherParticipantReadAtValue >= getMessageTimestampValue(message) ? 'seen' : 'delivered'
    }

    return derivedStatuses
  }, [
    currentProfileId,
    resolvedConversation?.kind,
    selectedMessages,
    selectedOtherConversationParticipant,
  ])

  const lastMessage = selectedMessages[selectedMessages.length - 1] ?? null
  const isMobileThreadView = mobileView === 'thread' && Boolean(selectedProfile)

  const scrollThreadToBottom = useCallback(
    (behavior: ScrollBehavior = 'auto', force = false) => {
      const container = threadScrollRef.current

      if (!container || (isComposerFocusedRef.current && !force)) {
        return
      }

      container.scrollTo({
        top: container.scrollHeight,
        behavior,
      })
      isThreadNearBottomRef.current = true
    },
    []
  )

  const setThreadScrollContainer = useCallback((node: HTMLDivElement | null) => {
    threadScrollRef.current = node

    if (node) {
      isThreadNearBottomRef.current = isThreadNearBottom(node)
    }
  }, [])

  const handleThreadScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    isThreadNearBottomRef.current = isThreadNearBottom(event.currentTarget)
  }, [])

  const handleComposerFocus = useCallback(() => {
    isComposerFocusedRef.current = true
  }, [])

  const handleComposerBlur = useCallback(() => {
    isComposerFocusedRef.current = false
  }, [])

  const updateConversationLastMessage = useCallback((conversationId: string, createdAt: string) => {
    setConversations((currentConversations) =>
      currentConversations.map((conversation) => {
        if (conversation.id !== conversationId) {
          return conversation
        }

        if (
          conversation.last_message_at &&
          new Date(conversation.last_message_at).getTime() > new Date(createdAt).getTime()
        ) {
          return conversation
        }

        return {
          ...conversation,
          last_message_at: createdAt,
        }
      })
    )
  }, [])

  const addOptimisticMessage = useCallback(
    (message: ConversationMessage) => {
      setMessages((currentMessages) => sortConversationMessages([...currentMessages, message]))
      updateConversationLastMessage(message.conversation_id, message.created_at)
    },
    [updateConversationLastMessage]
  )

  const markMessageDeliveryState = useCallback(
    (messageId: string, deliveryState: ConversationMessage['delivery_state']) => {
      setMessages((currentMessages) =>
        currentMessages.map((message) =>
          message.id === messageId
            ? {
                ...message,
                delivery_state: deliveryState,
              }
            : message
        )
      )
    },
    []
  )

  const mergeIncomingMessage = useCallback(
    (incomingMessage: ConversationMessage, optimisticId?: string | null) => {
      if (incomingMessage.deleted_at) {
        setMessages((currentMessages) =>
          currentMessages.filter(
            (message) => message.id !== incomingMessage.id && message.id !== optimisticId
          )
        )
        return
      }

      setMessages((currentMessages) => {
        const oldestPendingOwnMessage =
          incomingMessage.sender_id === currentProfileId
            ? currentMessages
                .filter(
                  (message) =>
                    message.delivery_state === 'pending' &&
                    message.sender_id === currentProfileId &&
                    message.conversation_id === incomingMessage.conversation_id
                )
                .sort(
                  (left, right) =>
                    getStableMessageTimestampValue(left) - getStableMessageTimestampValue(right)
                )[0] ?? null
            : null
        const fallbackOptimisticMessage =
          currentMessages
            .filter((message) => matchesOptimisticMessage(message, incomingMessage))
            .sort(
              (left, right) =>
                Math.abs(
                  getMessageTimestampValue(left) - getMessageTimestampValue(incomingMessage)
                ) -
                Math.abs(
                  getMessageTimestampValue(right) - getMessageTimestampValue(incomingMessage)
                )
            )[0] ?? null
        const matchedOptimisticMessage =
          currentMessages.find((message) => message.id === optimisticId) ??
          oldestPendingOwnMessage ??
          fallbackOptimisticMessage ??
          null
        const resolvedOptimisticId = matchedOptimisticMessage?.id ?? optimisticId
        const nextMessages = currentMessages.filter((message) => {
          if (message.id === incomingMessage.id || message.id === resolvedOptimisticId) {
            return false
          }

          return true
        })

        if (matchedOptimisticMessage) {
          const reconciledMessage: ConversationMessage = {
            ...incomingMessage,
            client_id: matchedOptimisticMessage.client_id,
            client_created_at: matchedOptimisticMessage.client_created_at,
          }

          nextMessages.push(reconciledMessage)
        } else {
          nextMessages.push(incomingMessage)
        }

        return sortConversationMessages(nextMessages)
      })
      updateConversationLastMessage(incomingMessage.conversation_id, incomingMessage.created_at)
    },
    [currentProfileId, updateConversationLastMessage]
  )

  const removeMessage = useCallback((messageId: string) => {
    setMessages((currentMessages) =>
      currentMessages.filter((message) => message.id !== messageId)
    )
  }, [])

  const getErrorMessage = useCallback(
    (error: unknown, fallback: string) => normalizeErrorMessage(error, language, fallback),
    [language]
  )
  const showToast = useCallback((message: string, tone: NoticeState['tone']) => {
    const toastId = Date.now() + Math.floor(Math.random() * 1000)

    setToasts((currentToasts) => [...currentToasts, { id: toastId, message, tone }])

    window.setTimeout(() => {
      setToasts((currentToasts) => currentToasts.filter((toast) => toast.id !== toastId))
    }, 4200)
  }, [])

  const loadMessagingData = useCallback(async (currentUser: User) => {
    const ensuredProfile = await ensureProfileRow(currentUser)

    let safeParticipants: ConversationParticipant[] = []
    let safeChatRequests: ChatRequest[] = []
    let safeConversationPreferences: ConversationPreference[] = []
    let safeLockedChatPasswordConfigured = false

    const participantsQuery = CHAT_RESCUE_MODE
      ? supabase
          .from('conversation_participants')
          .select('conversation_id, user_id, role, joined_at, last_read_at, archived_at, left_at')
          .is('left_at', null)
      : supabase
          .from('conversation_participants')
          .select(
            'conversation_id, user_id, role, joined_at, last_read_at, cleared_at, archived_at, left_at'
          )
          .is('left_at', null)

    const [{ data: participantRows, error: participantsError }, { data: requestRows, error: requestsError }] =
      await Promise.all([
        participantsQuery,
        supabase
          .from('chat_requests')
          .select(
            'id, requester_id, target_id, status, created_at, updated_at, responded_at, conversation_id'
          )
          .in('status', ['pending', 'accepted'])
          .or(`requester_id.eq.${ensuredProfile.id},target_id.eq.${ensuredProfile.id}`)
          .order('created_at', { ascending: false }),
      ])

    if (requestsError) {
      console.warn(
        'Chat requests could not be loaded:',
        getErrorMessage(requestsError, text.errors.generic)
      )
    } else {
      safeChatRequests = (requestRows as ChatRequest[] | null) ?? []
    }

    if (participantsError) {
      console.warn(
        'Conversation participants could not be loaded:',
        getErrorMessage(participantsError, text.errors.generic)
      )
    } else {
      safeParticipants = ((participantRows as ConversationParticipant[] | null) ?? []).map(
        (participant) => ({
          ...participant,
          cleared_at: participant.cleared_at ?? null,
        })
      )
    }

    const myConversationIds = Array.from(
      new Set(
        safeParticipants
          .filter(
            (participant) =>
              participant.user_id === ensuredProfile.id &&
              participant.left_at === null &&
              participant.archived_at === null
          )
          .map((participant) => participant.conversation_id)
      )
    )

    let safeConversations: Conversation[] = []
    let safeMessages: ConversationMessage[] = []

    if (myConversationIds.length > 0) {
      const [
        { data: conversationRows, error: conversationsError },
        { data: messageRows, error: messagesError },
        { data: conversationPreferenceRows, error: conversationPreferencesError },
      ] = await Promise.all([
        supabase
          .from('conversations')
          .select(
            'id, kind, created_by, direct_key, title, archived_at, last_message_at, created_at, updated_at'
          )
          .in('id', myConversationIds)
          .order('last_message_at', { ascending: false, nullsFirst: false }),
        supabase
          .from('conversation_messages')
          .select(
            'id, conversation_id, sender_id, message_type, content, created_at, deleted_at'
          )
          .in('conversation_id', myConversationIds)
          .is('deleted_at', null)
          .order('created_at', { ascending: true }),
        supabase
          .from('conversation_preferences')
          .select('conversation_id, user_id, is_favorite, is_locked, created_at, updated_at')
          .eq('user_id', ensuredProfile.id)
          .in('conversation_id', myConversationIds),
      ])

      if (conversationsError) {
        console.warn(
          'Conversations could not be loaded:',
          getErrorMessage(conversationsError, text.errors.generic)
        )
      } else {
        safeConversations = (conversationRows as Conversation[] | null) ?? []
      }

      if (messagesError) {
        console.warn(
          'Messages could not be loaded:',
          getErrorMessage(messagesError, text.errors.generic)
        )
      } else {
        safeMessages = (messageRows as ConversationMessage[] | null) ?? []
      }

      if (conversationPreferencesError) {
        console.warn(
          'Conversation preferences could not be loaded:',
          getErrorMessage(conversationPreferencesError, text.errors.generic)
        )
      } else {
        safeConversationPreferences =
          (conversationPreferenceRows as ConversationPreference[] | null) ?? []
      }
    }

    const relatedProfileIds = new Set<string>([ensuredProfile.id])

    for (const participant of safeParticipants) {
      if (participant.user_id !== ensuredProfile.id) {
        relatedProfileIds.add(participant.user_id)
      }
    }

    for (const request of safeChatRequests) {
      if (request.requester_id !== ensuredProfile.id) {
        relatedProfileIds.add(request.requester_id)
      }

      if (request.target_id !== ensuredProfile.id) {
        relatedProfileIds.add(request.target_id)
      }
    }

    const visibleProfileIds = Array.from(relatedProfileIds)
    let safeProfiles: Profile[] = [ensuredProfile]
    let safeNacomPassMemberships: NacomPassMembership[] = []
    let safeNacomPassPreferences: NacomPassPreferences[] = []
    let lockedChatPasswordRows: LockedChatPasswordState[] | null = null
    let lockedChatPasswordError: unknown = null

    if (visibleProfileIds.length > 0) {
      const [
        { data: profileRows, error: profilesError },
        { data: membershipRows, error: membershipsError },
        { data: preferenceRows, error: preferencesError },
      ] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, username, display_name, bio, avatar_path, language, theme, last_seen_at')
          .in('id', visibleProfileIds),
        supabase
          .from('nacom_pass_memberships')
          .select(
            'user_id, tier, status, source, source_code_id, activated_at, activated_by, revoked_at, revoked_by, revoke_reason, updated_at'
          )
          .in('user_id', visibleProfileIds),
        supabase
          .from('nacom_pass_preferences')
          .select('user_id, font_style, profile_background_style, app_surface_effect')
          .in('user_id', visibleProfileIds),
      ])

      if (!CHAT_RESCUE_MODE) {
        const { data, error } = await supabase.rpc('get_locked_chat_password_state')
        lockedChatPasswordRows = (data as LockedChatPasswordState[] | null) ?? null
        lockedChatPasswordError = error
      }

      if (profilesError) {
        throw profilesError
      }

      if (membershipsError) {
        console.warn(
          'Nacom Pass memberships could not be loaded:',
          getErrorMessage(membershipsError, text.errors.generic)
        )
      } else {
        safeNacomPassMemberships = (membershipRows as NacomPassMembership[] | null) ?? []
      }

      if (preferencesError) {
        console.warn(
          'Nacom Pass preferences could not be loaded:',
          getErrorMessage(preferencesError, text.errors.generic)
        )
      } else {
        safeNacomPassPreferences = (preferenceRows as NacomPassPreferences[] | null) ?? []
      }

      if (lockedChatPasswordError) {
        console.warn(
          'Locked chat password state could not be loaded:',
          getErrorMessage(lockedChatPasswordError, text.errors.generic)
        )
      } else if (CHAT_RESCUE_MODE) {
        safeLockedChatPasswordConfigured = false
      } else {
        const passwordState = (lockedChatPasswordRows ?? [])[0] ?? null
        safeLockedChatPasswordConfigured = Boolean(passwordState?.has_password)
      }

      safeProfiles = (profileRows as Profile[] | null) ?? []
    }

    const mergedProfiles = [
      ensuredProfile,
      ...safeProfiles.filter((profile) => profile.id !== ensuredProfile.id),
    ]

    const avatarEntries = await Promise.all(
      mergedProfiles.map(async (profile) => [
        profile.id,
        await createAvatarUrl(profile.avatar_path),
      ] as const)
    )

    setProfiles(mergedProfiles)
    setParticipants(safeParticipants)
    setConversationPreferences(safeConversationPreferences)
    setConversations(safeConversations)
    setMessages((currentMessages) => {
      const transientMessages = currentMessages.filter((message) => Boolean(message.delivery_state))
      const mergedMessages = [...safeMessages]

      for (const transientMessage of transientMessages) {
        const hasConfirmedMatch = mergedMessages.some(
          (message) =>
            message.id === transientMessage.id || matchesOptimisticMessage(transientMessage, message)
        )

        if (!hasConfirmedMatch) {
          mergedMessages.push(transientMessage)
        }
      }

      return sortConversationMessages(mergedMessages)
    })
    setChatRequests(safeChatRequests)
    setNacomPassMemberships(safeNacomPassMemberships)
    setNacomPassPreferences(safeNacomPassPreferences)
    setLockedChatPasswordConfigured(safeLockedChatPasswordConfigured)
    setAvatarUrls(Object.fromEntries(avatarEntries))
  }, [getErrorMessage, text.errors.generic])

  const queueMessagingRefresh = useCallback(
    (currentUser: User, delayMs = 120) => {
      if (refreshTimeoutRef.current !== null) {
        return
      }

      refreshTimeoutRef.current = window.setTimeout(() => {
        refreshTimeoutRef.current = null

        void loadMessagingData(currentUser).catch((loadError: unknown) => {
          setChatNotice({
            message: getErrorMessage(loadError, text.errors.generic),
            tone: 'error',
          })
        })
      }, delayMs)
    },
    [getErrorMessage, loadMessagingData, text.errors.generic]
  )

  useEffect(() => {
    return () => {
      if (refreshTimeoutRef.current !== null) {
        window.clearTimeout(refreshTimeoutRef.current)
      }
    }
  }, [])

  const handlePrivateSearch = useCallback(async () => {
    const rawValue = privateSearchValue.trim()
    const normalizedValue = rawValue.startsWith('@') ? rawValue.slice(1) : rawValue
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        rawValue
      )
    const isUsername = /^@[a-z0-9_]{3,24}$/i.test(rawValue)

    if (!rawValue) {
      setPrivateSearchResult(null)
      setPrivateSearchMessage('')
      return
    }

    if (!isUuid && !isUsername) {
      setPrivateSearchResult(null)
      setPrivateSearchMessage(text.chat.privateSearchInvalid)
      return
    }

    setIsPrivateSearchLoading(true)
    setPrivateSearchMessage('')

    try {
      const { data, error } = await supabase.rpc('search_private_profile', {
        identifier: isUuid ? rawValue : normalizedValue,
      })

      if (error) {
        setPrivateSearchResult(null)
        setPrivateSearchMessage(getErrorMessage(error, text.errors.generic))
        return
      }

      const profileRow = ((data as Profile[] | null) ?? [])[0] ?? null

      if (!profileRow) {
        setPrivateSearchResult(null)
        setPrivateSearchMessage(text.chat.privateSearchNoResult)
        return
      }

      const existingConversation = directConversationByProfile.get(profileRow.id) ?? null
      const matchingRequest = findPendingRequestForProfile(profileRow.id)
      const canReuseConversation =
        existingConversation !== null || reusableRelationshipProfileIdSet.has(profileRow.id)
      const [
        avatarUrl,
        { data: membershipRow },
        { data: preferenceRow },
      ] = await Promise.all([
        createAvatarUrl(profileRow.avatar_path),
        supabase
          .from('nacom_pass_memberships')
          .select(
            'user_id, tier, status, source, source_code_id, activated_at, activated_by, revoked_at, revoked_by, revoke_reason, updated_at'
          )
          .eq('user_id', profileRow.id)
          .maybeSingle(),
        supabase
          .from('nacom_pass_preferences')
          .select('user_id, font_style, profile_background_style, app_surface_effect')
          .eq('user_id', profileRow.id)
          .maybeSingle(),
      ])

      setProfiles((currentProfiles) => {
        const nextProfiles = currentProfiles.filter((profile) => profile.id !== profileRow.id)
        return [...nextProfiles, profileRow]
      })
      setNacomPassMemberships((currentMemberships) => {
        const nextMemberships = currentMemberships.filter(
          (membership) => membership.user_id !== profileRow.id
        )

        if (membershipRow) {
          nextMemberships.push(membershipRow as NacomPassMembership)
        }

        return nextMemberships
      })
      setNacomPassPreferences((currentPreferences) => {
        const nextPreferences = currentPreferences.filter(
          (preference) => preference.user_id !== profileRow.id
        )

        if (preferenceRow) {
          nextPreferences.push(preferenceRow as NacomPassPreferences)
        }

        return nextPreferences
      })
      setAvatarUrls((currentAvatarUrls) => ({
        ...currentAvatarUrls,
        [profileRow.id]: avatarUrl,
      }))
      setPrivateSearchResult({
        profile: profileRow,
        request: matchingRequest,
        conversation: existingConversation,
      })
      setPrivateSearchMessage(
        getPrivateSearchStateMessage({
          pendingRequest: matchingRequest,
          canReuseConversation,
          conversation: existingConversation,
        })
      )

      if (
        !existingConversation ||
        !lockedConversationIdSet.has(existingConversation.id) ||
        (lockedChatsAvailabilityState === 'available' && isLockedSectionUnlocked)
      ) {
        setSelectedProfileId(profileRow.id)
        setActiveConversationId(existingConversation?.id ?? null)
        setActiveThreadBinding(
          existingConversation
            ? {
                profileId: profileRow.id,
                conversationId: existingConversation.id,
              }
            : null
        )
        setComposerValue('')
        setChatNotice(null)
      }
    } catch (searchError) {
      setPrivateSearchResult(null)
      setPrivateSearchMessage(getErrorMessage(searchError, text.errors.generic))
    } finally {
      setIsPrivateSearchLoading(false)
    }
  }, [
      directConversationByProfile,
      findPendingRequestForProfile,
      getErrorMessage,
      getPrivateSearchStateMessage,
      isLockedSectionUnlocked,
      lockedChatsAvailabilityState,
      lockedConversationIdSet,
      privateSearchValue,
      reusableRelationshipProfileIdSet,
      text.chat.privateSearchInvalid,
      text.chat.privateSearchNoResult,
    text.errors.generic,
  ])

  const createDirectConversationRescueFallback = useCallback(
    async (otherUserId: string) => {
      if (!currentProfileId) {
        return null
      }

      const directKey = [currentProfileId, otherUserId].sort().join(':')
      const nowIso = new Date().toISOString()
      const findConversationByDirectKey = async () => {
        const { data, error } = await supabase
          .from('conversations')
          .select('id')
          .eq('kind', 'direct')
          .eq('direct_key', directKey)
          .maybeSingle()

        if (error) {
          throw error
        }

        return (data as { id: string } | null) ?? null
      }

      let conversationId: string | null = null
      const existingConversation = await findConversationByDirectKey()
      conversationId = existingConversation?.id ?? null

      if (!conversationId) {
        const { data, error } = await supabase
          .from('conversations')
          .insert({
            kind: 'direct',
            created_by: currentProfileId,
            direct_key: directKey,
            last_message_at: nowIso,
          })
          .select('id')
          .single()

        if (error) {
          if (error.code === '23505') {
            const raceConversation = await findConversationByDirectKey()
            conversationId = raceConversation?.id ?? null
          } else {
            throw error
          }
        } else {
          conversationId = (data as { id?: string } | null)?.id ?? null
        }
      }

      if (!conversationId) {
        return null
      }

      const { error: participantUpsertError } = await supabase
        .from('conversation_participants')
        .upsert(
          [
            {
              conversation_id: conversationId,
              user_id: currentProfileId,
              role: 'owner',
            },
            {
              conversation_id: conversationId,
              user_id: otherUserId,
              role: 'member',
            },
          ],
          { onConflict: 'conversation_id,user_id' }
        )

      if (participantUpsertError) {
        throw participantUpsertError
      }

      const { error: participantRestoreError } = await supabase
        .from('conversation_participants')
        .update({
          archived_at: null,
          left_at: null,
        })
        .eq('conversation_id', conversationId)
        .in('user_id', [currentProfileId, otherUserId])

      if (participantRestoreError) {
        throw participantRestoreError
      }

      return conversationId
    },
    [currentProfileId]
  )

  const ensureDirectConversation = useCallback(
    async (profile: Profile) => {
      if (!user || !currentProfileId || profile.id === currentProfileId) return null

      if (pendingConversationProfileId === profile.id) {
        return null
      }

      const existingConversation = directConversationByProfile.get(profile.id)

      if (existingConversation) {
        setPendingConversationProfileId(null)
        return existingConversation.id
      }

      setPendingConversationProfileId(profile.id)
      setChatNotice(null)

      let nextConversationId: string | null = null
      let conversationCreationError: unknown = null
      const { data, error } = await supabase.rpc('create_direct_conversation', {
        other_user_id: profile.id,
      })

      if (error) {
        conversationCreationError = error
      } else if (typeof data === 'string') {
        nextConversationId = data
      }

      if (!nextConversationId && CHAT_RESCUE_MODE) {
        try {
          nextConversationId = await createDirectConversationRescueFallback(profile.id)
          if (nextConversationId) {
            console.debug('[ChatScreen][Debug] rescue conversation fallback created/bound', {
              profileId: profile.id,
              conversationId: nextConversationId,
            })
          }
        } catch (fallbackError) {
          conversationCreationError = fallbackError
        }
      }

      if (!nextConversationId) {
        setChatNotice({
          message: conversationCreationError
            ? getErrorMessage(conversationCreationError, text.chat.conversationNotCreated)
            : text.chat.conversationNotCreated,
          tone: 'error',
        })
        setPendingConversationProfileId(null)
        return null
      }

      try {
        const { error: restoreParticipantError } = await supabase
          .from('conversation_participants')
          .update({
            archived_at: null,
            left_at: null,
          })
          .eq('conversation_id', nextConversationId)
          .eq('user_id', currentProfileId)

        if (restoreParticipantError) {
          throw restoreParticipantError
        }

        await loadMessagingData(user)
        setChatNotice({
          message: text.chat.conversationReady,
          tone: 'info',
        })
      } catch (loadError) {
        setChatNotice({
          message: getErrorMessage(loadError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setPendingConversationProfileId(null)
      }

      return nextConversationId
    },
    [
      createDirectConversationRescueFallback,
      directConversationByProfile,
      loadMessagingData,
      currentProfileId,
      pendingConversationProfileId,
      text.chat.conversationReady,
      text.chat.conversationNotCreated,
      getErrorMessage,
      text.errors.generic,
      user,
    ]
  )

  const openThreadForProfile = useCallback(
    (profileId: string, conversationId?: string | null) => {
      const nextConversationId = conversationId ?? directConversationByProfile.get(profileId)?.id ?? null
      setSelectedProfileId(profileId)
      setActiveConversationId(nextConversationId)
      setActiveThreadBinding(
        nextConversationId
          ? {
              profileId,
              conversationId: nextConversationId,
            }
          : null
      )
      setComposerValue('')
      setChatNotice(null)
      setMobileView('thread')
    },
    [directConversationByProfile]
  )

  const openOrRestoreConversationForProfile = useCallback(
    async (profileId: string) => {
      const profile =
        profileMap.get(profileId) ??
        (resolvedPrivateSearchResult?.profile.id === profileId ? resolvedPrivateSearchResult.profile : null)

      if (!profile) {
        openThreadForProfile(profileId)
        return
      }

      const conversationId = await ensureDirectConversation(profile)

      if (!conversationId) {
        return
      }

      openThreadForProfile(profileId, conversationId)
    },
    [ensureDirectConversation, openThreadForProfile, profileMap, resolvedPrivateSearchResult]
  )

  const handleCreateChatRequest = useCallback(
    async (profileId: string) => {
      if (!user || !currentProfileId || profileId === currentProfileId) return

      if (reusableRelationshipProfileIdSet.has(profileId)) {
        await openOrRestoreConversationForProfile(profileId)
        return
      }

      setRequestActionKey(profileId)
      setChatNotice(null)

      try {
        const { error } = await supabase.rpc('create_chat_request', {
          target_user_id: profileId,
        })

        if (error) {
          const message = getErrorMessage(error, text.errors.generic)
          setChatNotice({ message, tone: 'error' })

          if (resolvedPrivateSearchResult?.profile.id === profileId) {
            setPrivateSearchMessage(message)
          }

          return
        }

        await loadMessagingData(user)
        setSelectedProfileId(profileId)
        setActiveConversationId(null)
        setActiveThreadBinding(null)
        setChatNotice({
          message: text.chat.requestSent,
          tone: 'success',
        })

        if (resolvedPrivateSearchResult?.profile.id === profileId) {
          setPrivateSearchMessage(text.chat.requestSent)
        }
      } catch (requestError) {
        const message = getErrorMessage(requestError, text.errors.generic)
        setChatNotice({ message, tone: 'error' })

        if (resolvedPrivateSearchResult?.profile.id === profileId) {
          setPrivateSearchMessage(message)
        }
      } finally {
        setRequestActionKey(null)
      }
    },
    [
      currentProfileId,
      getErrorMessage,
      loadMessagingData,
      openOrRestoreConversationForProfile,
      reusableRelationshipProfileIdSet,
      resolvedPrivateSearchResult?.profile.id,
      text.chat.requestSent,
      text.errors.generic,
      user,
    ]
  )

  const handleRespondToRequest = useCallback(
    async (requestId: string, decision: 'accepted' | 'rejected') => {
      if (!user || !currentProfileId) return

      const relatedRequest = chatRequests.find((request) => request.id === requestId)

      if (!relatedRequest) return

      const relatedProfileId =
        relatedRequest.requester_id === currentProfileId
          ? relatedRequest.target_id
          : relatedRequest.requester_id

      setRequestActionKey(requestId)
      setChatNotice(null)

      try {
        const { error } = await supabase.rpc('respond_to_chat_request', {
          request_id: requestId,
          decision,
        })

        if (error) {
          const message = getErrorMessage(error, text.errors.generic)
          setChatNotice({ message, tone: 'error' })
          return
        }

        await loadMessagingData(user)
        setSelectedProfileId(relatedProfileId)
        setActiveConversationId(null)
        setActiveThreadBinding(null)
        setChatNotice({
          message:
            decision === 'accepted' ? text.chat.requestAccepted : text.chat.requestRejected,
          tone: decision === 'accepted' ? 'success' : 'info',
        })

        if (resolvedPrivateSearchResult?.profile.id === relatedProfileId) {
          setPrivateSearchMessage(
            decision === 'accepted'
              ? text.chat.requestAccepted
              : text.chat.requestRejected
          )
        }
      } catch (requestError) {
        setChatNotice({
          message: getErrorMessage(requestError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setRequestActionKey(null)
      }
    },
    [
      chatRequests,
      currentProfileId,
      getErrorMessage,
      loadMessagingData,
      resolvedPrivateSearchResult?.profile.id,
      text.chat.requestAccepted,
      text.chat.requestRejected,
      text.errors.generic,
      user,
    ]
  )

  const handleCancelChatRequest = useCallback(
    async (requestId: string) => {
      if (!user) return

      const relatedRequest = chatRequests.find((request) => request.id === requestId)
      if (!relatedRequest) return

      const relatedProfileId = relatedRequest.target_id

      setRequestActionKey(requestId)
      setChatNotice(null)

      try {
        const { error } = await supabase.rpc('cancel_chat_request', {
          request_id: requestId,
        })

        if (error) {
          const message = getErrorMessage(error, text.errors.generic)
          setChatNotice({ message, tone: 'error' })
          return
        }

        await loadMessagingData(user)
        setChatNotice({
          message: text.chat.requestCancelled,
          tone: 'info',
        })

        if (resolvedPrivateSearchResult?.profile.id === relatedProfileId) {
          setPrivateSearchMessage(text.chat.requestCancelled)
        }
      } catch (requestError) {
        setChatNotice({
          message: getErrorMessage(requestError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setRequestActionKey(null)
      }
    },
    [
      chatRequests,
      getErrorMessage,
      loadMessagingData,
      resolvedPrivateSearchResult?.profile.id,
      text.chat.requestCancelled,
      text.errors.generic,
      user,
    ]
  )

  const updateConversationPreferenceState = useCallback(
    (
      conversationId: string,
      patch: Partial<Pick<ConversationPreference, 'is_favorite' | 'is_locked'>>
    ) => {
      if (!currentProfileId) {
        return
      }

      const timestamp = new Date().toISOString()

      setConversationPreferences((currentPreferences) => {
        const existingPreference =
          currentPreferences.find(
            (preference) =>
              preference.conversation_id === conversationId && preference.user_id === currentProfileId
          ) ?? null
        const nextPreference: ConversationPreference = {
          conversation_id: conversationId,
          user_id: currentProfileId,
          is_favorite: existingPreference?.is_favorite ?? false,
          is_locked: existingPreference?.is_locked ?? false,
          created_at: existingPreference?.created_at ?? timestamp,
          updated_at: timestamp,
          ...patch,
        }

        if (!nextPreference.is_favorite && !nextPreference.is_locked) {
          return currentPreferences.filter(
            (preference) =>
              !(
                preference.conversation_id === conversationId &&
                preference.user_id === currentProfileId
              )
          )
        }

        if (existingPreference) {
          return currentPreferences.map((preference) =>
            preference.conversation_id === conversationId &&
            preference.user_id === currentProfileId
              ? nextPreference
              : preference
          )
        }

        return [...currentPreferences, nextPreference]
      })
    },
    [currentProfileId]
  )

  const persistConversationPreference = useCallback(
    async (
      conversationId: string,
      nextPreference: Pick<ConversationPreference, 'is_favorite' | 'is_locked'>
    ) => {
      if (!currentProfileId) {
        return
      }

      if (!nextPreference.is_favorite && !nextPreference.is_locked) {
        const { error } = await supabase
          .from('conversation_preferences')
          .delete()
          .eq('conversation_id', conversationId)
          .eq('user_id', currentProfileId)

        if (error) {
          throw error
        }

        return
      }

      const { error } = await supabase.from('conversation_preferences').upsert(
        {
          conversation_id: conversationId,
          user_id: currentProfileId,
          is_favorite: nextPreference.is_favorite,
          is_locked: nextPreference.is_locked,
        },
        { onConflict: 'conversation_id,user_id' }
      )

      if (error) {
        throw error
      }
    },
    [currentProfileId]
  )

  const handleClearConversation = useCallback(async () => {
    if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
      return
    }

    if (!user || !currentProfileId || !resolvedConversationId || isClearingConversation) {
      return
    }

    const confirmed = window.confirm(clearConversationConfirmCopy)

    if (!confirmed) {
      return
    }

    const conversationId = resolvedConversationId
    const clearedAt = new Date().toISOString()

    setIsClearingConversation(true)
    setChatNotice(null)
    setParticipants((currentParticipants) =>
      currentParticipants.map((participant) =>
        participant.conversation_id === conversationId && participant.user_id === currentProfileId
          ? {
              ...participant,
              cleared_at: clearedAt,
            }
          : participant
      )
    )

    try {
      const { error } = await supabase
        .from('conversation_participants')
        .update({ cleared_at: clearedAt })
        .eq('conversation_id', conversationId)
        .eq('user_id', currentProfileId)
        .is('left_at', null)

      if (error) {
        throw error
      }

      showToast(clearConversationSuccessCopy, 'success')
    } catch (clearError) {
      await loadMessagingData(user)
      showToast(getErrorMessage(clearError, text.errors.generic), 'error')
    } finally {
      setIsClearingConversation(false)
    }
  }, [
    clearConversationConfirmCopy,
    clearConversationSuccessCopy,
    currentProfileId,
    getErrorMessage,
    isClearingConversation,
    loadMessagingData,
    resolvedConversationId,
    showToast,
    text.errors.generic,
    user,
  ])

  const handleDeleteConversation = useCallback(async () => {
    if (
      !user ||
      !currentProfileId ||
      !resolvedConversationId ||
      !selectedProfile?.id ||
      isDeletingConversation
    ) {
      return
    }

    const confirmed = window.confirm(deleteConversationConfirmCopy)

    if (!confirmed) {
      return
    }

    const conversationId = resolvedConversationId
    const profileId = selectedProfile.id
    const archivedAt = new Date().toISOString()

    setIsDeletingConversation(true)
    setChatNotice(null)
    setConversations((currentConversations) =>
      currentConversations.filter((conversation) => conversation.id !== conversationId)
    )
    setParticipants((currentParticipants) =>
      currentParticipants.map((participant) =>
        participant.conversation_id === conversationId && participant.user_id === currentProfileId
          ? {
              ...participant,
              archived_at: archivedAt,
            }
          : participant
      )
    )
    setConversationPreferences((currentPreferences) =>
      currentPreferences.filter(
        (preference) =>
          !(
            preference.conversation_id === conversationId && preference.user_id === currentProfileId
          )
      )
    )
    setMessages((currentMessages) =>
      currentMessages.filter((message) => message.conversation_id !== conversationId)
    )
    setPrivateSearchResult((currentResult) =>
      currentResult?.conversation?.id === conversationId
        ? {
            ...currentResult,
            conversation: null,
          }
        : currentResult
    )
    setPrivateSearchMessage((currentMessage) =>
      currentMessage && resolvedPrivateSearchResult?.conversation?.id === conversationId ? '' : currentMessage
    )
    setSelectedProfileId((currentSelectedProfileId) =>
      currentSelectedProfileId === profileId ? null : currentSelectedProfileId
    )
    setActiveConversationId((currentActiveConversationId) =>
      currentActiveConversationId === conversationId ? null : currentActiveConversationId
    )
    setActiveThreadBinding((currentBinding) =>
      currentBinding?.conversationId === conversationId ? null : currentBinding
    )
    setComposerValue('')
    setMobileView('inbox')
    previousConversationIdRef.current = null
    previousMessageCountRef.current = 0

    try {
      const [{ error: participantError }, { error: preferenceError }] = await Promise.all([
        supabase
          .from('conversation_participants')
          .update({ archived_at: archivedAt })
          .eq('conversation_id', conversationId)
          .eq('user_id', currentProfileId)
          .is('left_at', null),
        supabase
          .from('conversation_preferences')
          .delete()
          .eq('conversation_id', conversationId)
          .eq('user_id', currentProfileId),
      ])

      if (participantError) {
        throw participantError
      }

      if (preferenceError) {
        throw preferenceError
      }

      showToast(deleteConversationSuccessCopy, 'success')
    } catch (deleteError) {
      try {
        await loadMessagingData(user)
      } catch {
        // Keep the original delete error visible even if the recovery refresh also fails.
      }
      showToast(getErrorMessage(deleteError, text.errors.generic), 'error')
    } finally {
      setIsDeletingConversation(false)
    }
  }, [
    currentProfileId,
    deleteConversationConfirmCopy,
    deleteConversationSuccessCopy,
    getErrorMessage,
    isDeletingConversation,
    loadMessagingData,
    resolvedPrivateSearchResult?.conversation?.id,
    resolvedConversationId,
    selectedProfile?.id,
    showToast,
    text.errors.generic,
    user,
  ])

  const handleCloseActiveChat = useCallback(() => {
    setSelectedProfileId(null)
    setActiveConversationId(null)
    setActiveThreadBinding(null)
    setComposerValue('')
    setChatNotice(null)
    setMobileView('inbox')
    previousConversationIdRef.current = null
    previousMessageCountRef.current = 0
  }, [])

  const openSettingsPanel = useCallback((section: SettingsSectionView) => {
    setSettingsInitialSection(section)
    setIsAppMenuOpen(false)
    setIsSettingsOpen(true)
  }, [])

  const handleOpenNacomPassPanel = useCallback(() => {
    setIsAppMenuOpen(false)
    setIsNacomPassOpen(true)
  }, [])

  const handleRequestLockedAccess = useCallback(
    (profileId: string | null = null) => {
      if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
        return
      }

      if (lockedChatsAvailabilityState === 'expired') {
        setLockedChatTargetProfileId(profileId)
        return
      }

      if (myMembershipRank < 2) {
        setChatNotice({
          message:
            lockedChatsAvailabilityState === 'grace'
              ? lockedChatsGraceMessage
              : lockedChatsPremiumMessage,
          tone: 'info',
        })
        return
      }

      if (!lockedChatPasswordConfigured) {
        setSettingsNotice({
          message: lockedChatPasswordMissingMessage,
          tone: 'info',
        })
        openSettingsPanel('session')
        return
      }

      setLockedChatTargetProfileId(profileId)
      setLockedChatPassword('')
      setLockedChatNotice(null)
      setIsLockedChatAccessModalOpen(true)
    },
    [
      lockedChatsAvailabilityState,
      lockedChatsGraceMessage,
      lockedChatsPremiumMessage,
      lockedChatPasswordConfigured,
      lockedChatPasswordMissingMessage,
      myMembershipRank,
      openSettingsPanel,
    ]
  )

  const handleSelectProfile = useCallback(
    (profileId: string) => {
      void (async () => {
        const conversation = directConversationByProfile.get(profileId) ?? null

        if (
          !CHAT_RESCUE_DISABLE_ADVANCED_FEATURES &&
          conversation &&
          lockedConversationIdSet.has(conversation.id)
        ) {
          if (lockedChatsAvailabilityState !== 'available' || !isLockedSectionUnlocked) {
            handleRequestLockedAccess(profileId)
            return
          }
        }

        if (conversation) {
          openThreadForProfile(profileId)
          return
        }

        if (reusableRelationshipProfileIdSet.has(profileId) || CHAT_RESCUE_MODE) {
          await openOrRestoreConversationForProfile(profileId)
          return
        }

        openThreadForProfile(profileId)
      })()
    },
    [
      directConversationByProfile,
      handleRequestLockedAccess,
      isLockedSectionUnlocked,
      lockedChatsAvailabilityState,
      lockedConversationIdSet,
      openOrRestoreConversationForProfile,
      openThreadForProfile,
      reusableRelationshipProfileIdSet,
    ]
  )

  const handleUnlockLockedChat = useCallback(async () => {
    if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
      return
    }

    const normalizedPassword = lockedChatPassword.trim()

    if (normalizedPassword.length < 6) {
      setLockedChatNotice({
        message: lockedChatPasswordInvalidMessage,
        tone: 'error',
      })
      return
    }

    try {
      const { data, error } = await supabase.rpc('verify_locked_chat_password', {
        input_password: normalizedPassword,
      })

      if (error) {
        throw error
      }

      if (!data) {
        setLockedChatNotice({
          message:
            language === 'tr'
              ? 'Ortak parola eşleşmedi. Tekrar deneyin.'
              : 'The shared password did not match. Try again.',
          tone: 'error',
        })
        return
      }

      const nextProfileId = lockedChatTargetProfileId

      setIsLockedSectionUnlocked(true)
      setIsLockedChatAccessModalOpen(false)
      setLockedChatTargetProfileId(null)
      setLockedChatPassword('')
      setLockedChatNotice(null)

      if (nextProfileId) {
        openThreadForProfile(nextProfileId)
      }
    } catch (unlockError) {
      setLockedChatNotice({
        message: getErrorMessage(unlockError, text.errors.generic),
        tone: 'error',
      })
    }
  }, [
    getErrorMessage,
    language,
    lockedChatPassword,
    lockedChatPasswordInvalidMessage,
    lockedChatTargetProfileId,
    openThreadForProfile,
    text.errors.generic,
  ])

  const handleSaveLockedChatPassword = useCallback(
    async ({
      currentPassword,
      newPassword,
      confirmPassword,
    }: {
      currentPassword: string
      newPassword: string
      confirmPassword: string
    }) => {
      if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
        return
      }

      const normalizedCurrentPassword = currentPassword.trim()
      const normalizedNewPassword = newPassword.trim()
      const normalizedConfirmPassword = confirmPassword.trim()

      if (myMembershipRank < 2) {
        setSettingsNotice({
          message: lockedChatsPremiumMessage,
          tone: 'info',
        })
        return
      }

      if (normalizedNewPassword.length < 6) {
        setSettingsNotice({
          message:
            language === 'tr'
              ? 'Yeni ortak parola en az 6 karakter olmalı.'
              : 'Your new shared password must be at least 6 characters.',
          tone: 'error',
        })
        return
      }

      if (normalizedNewPassword !== normalizedConfirmPassword) {
        setSettingsNotice({
          message:
            language === 'tr'
              ? 'Yeni parola ve tekrar alanı eşleşmiyor.'
              : 'The new password and confirmation do not match.',
          tone: 'error',
        })
        return
      }

      if (lockedChatPasswordConfigured && !normalizedCurrentPassword) {
        setSettingsNotice({
          message:
            language === 'tr'
              ? 'Mevcut ortak parolanı girmen gerekiyor.'
              : 'Enter your current shared password to continue.',
          tone: 'error',
        })
        return
      }

      setIsSavingLockedChatPassword(true)
      setSettingsNotice(null)

      try {
        const { error } = await supabase.rpc('set_locked_chat_password', {
          new_password: normalizedNewPassword,
          current_password: lockedChatPasswordConfigured ? normalizedCurrentPassword : null,
        })

        if (error) {
          throw error
        }

        setLockedChatPasswordConfigured(true)
        setSettingsNotice({
          message:
            language === 'tr'
              ? 'Kilitli sohbet erişim parolan kaydedildi.'
              : 'Your locked chats access password was saved.',
          tone: 'success',
        })
      } catch (saveError) {
        setSettingsNotice({
          message: getErrorMessage(saveError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setIsSavingLockedChatPassword(false)
      }
    },
    [
      getErrorMessage,
      language,
      lockedChatPasswordConfigured,
      lockedChatsPremiumMessage,
      myMembershipRank,
      text.errors.generic,
    ]
  )

  const handleResolveLockedChatsDowngrade = useCallback(
    async (decision: 'unlock_chats' | 'remove_lock_setup') => {
      if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
        return
      }

      if (!user) {
        return
      }

      setIsResolvingLockedChatsDowngrade(true)
      setChatNotice(null)

      try {
        const { error } = await supabase.rpc('resolve_locked_chat_downgrade', {
          decision,
        })

        if (error) {
          throw error
        }

        setIsLockedSectionUnlocked(false)
        setIsLockedChatAccessModalOpen(false)
        setLockedChatTargetProfileId(null)
        setLockedChatPassword('')
        setLockedChatNotice(null)
        handleCloseActiveChat()
        await loadMessagingData(user)
        showToast(
          language === 'tr'
            ? 'Kilitli sohbet ayarların güncellendi.'
            : 'Your locked chats settings were updated.',
          'success'
        )
      } catch (resolutionError) {
        setChatNotice({
          message: getErrorMessage(resolutionError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setIsResolvingLockedChatsDowngrade(false)
      }
    },
    [
      getErrorMessage,
      handleCloseActiveChat,
      language,
      loadMessagingData,
      showToast,
      text.errors.generic,
      user,
    ]
  )

  const handleToggleFavoriteConversation = useCallback(
    async (conversationId: string) => {
      if (!user || favoriteActionConversationId === conversationId) {
        return
      }

      const existingPreference = conversationPreferenceMap.get(conversationId) ?? null
      const nextPreference = {
        is_favorite: !Boolean(existingPreference?.is_favorite),
        is_locked: Boolean(existingPreference?.is_locked),
      }

      setFavoriteActionConversationId(conversationId)
      updateConversationPreferenceState(conversationId, nextPreference)

      try {
        await persistConversationPreference(conversationId, nextPreference)
      } catch (favoriteError) {
        await loadMessagingData(user)
        showToast(getErrorMessage(favoriteError, text.errors.generic), 'error')
      } finally {
        setFavoriteActionConversationId(null)
      }
    },
    [
      conversationPreferenceMap,
      favoriteActionConversationId,
      getErrorMessage,
      loadMessagingData,
      persistConversationPreference,
      showToast,
      text.errors.generic,
      updateConversationPreferenceState,
      user,
    ]
  )

  const handleToggleConversationLock = useCallback(async () => {
    if (CHAT_RESCUE_DISABLE_ADVANCED_FEATURES) {
      return
    }

    if (!user || !resolvedConversationId || lockActionConversationId === resolvedConversationId) {
      return
    }

    if (!selectedConversationIsLocked && myMembershipRank < 2) {
      setChatNotice({
        message: lockedChatsPremiumMessage,
        tone: 'info',
      })
      return
    }

    if (!selectedConversationIsLocked && !lockedChatPasswordConfigured) {
      setSettingsNotice({
        message: lockedChatPasswordMissingMessage,
        tone: 'info',
      })
      openSettingsPanel('session')
      return
    }

    const conversationId = resolvedConversationId
    const nextPreference = {
      is_favorite: selectedConversationIsFavorite,
      is_locked: !selectedConversationIsLocked,
    }

    setLockActionConversationId(conversationId)
    setChatNotice(null)
    updateConversationPreferenceState(conversationId, nextPreference)

    if (nextPreference.is_locked) {
      handleCloseActiveChat()
    }

    try {
      await persistConversationPreference(conversationId, nextPreference)
      showToast(
        nextPreference.is_locked
          ? language === 'tr'
            ? 'Sohbet kilitli alana taşındı.'
            : 'The chat was moved to the locked area.'
          : language === 'tr'
            ? 'Sohbet kilitli alandan çıkarıldı.'
            : 'The chat was removed from the locked area.',
        'success'
      )
    } catch (lockError) {
      await loadMessagingData(user)
      showToast(getErrorMessage(lockError, text.errors.generic), 'error')
    } finally {
      setLockActionConversationId(null)
    }
  }, [
    getErrorMessage,
    handleCloseActiveChat,
    language,
    loadMessagingData,
    lockActionConversationId,
    lockedChatPasswordConfigured,
    lockedChatPasswordMissingMessage,
    lockedChatsPremiumMessage,
    myMembershipRank,
    openSettingsPanel,
    persistConversationPreference,
    resolvedConversationId,
    selectedConversationIsFavorite,
    selectedConversationIsLocked,
    showToast,
    text.errors.generic,
    updateConversationPreferenceState,
    user,
  ])

  const handleSendMessage = useCallback(async () => {
    const trimmedText = composerValue.trim()

    console.debug('[ChatScreen] handleSendMessage invoked', {
      selectedProfileId: selectedProfile?.id ?? null,
      selectedConversationId: selectedConversation?.id ?? null,
      activeConversationId,
      resolvedConversationId,
      activeThreadConversationId,
      pendingRequestId: selectedPendingRequest?.id ?? null,
      hasText: Boolean(trimmedText),
      isSending,
    })

    if (!trimmedText) {
      console.debug('[ChatScreen] handleSendMessage blocked: empty text', {
        selectedProfileId: selectedProfile?.id ?? null,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest?.id ?? null,
        pendingConversationProfileId,
        trimmedText,
        isSending,
      })
      return
    }

    if (!user || !currentProfileId || !selectedProfile) {
      console.error('[ChatScreen] handleSendMessage blocked: missing required identity state', {
        selectedProfileId: selectedProfile?.id ?? null,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest?.id ?? null,
        pendingConversationProfileId,
        hasUser: Boolean(user),
        hasCurrentProfileId: Boolean(currentProfileId),
        trimmedText,
        isSending,
      })
      setChatNotice({
        message: text.errors.generic,
        tone: 'error',
      })
      return
    }

    if (selectedPendingRequest && !CHAT_RESCUE_MODE) {
      console.debug('[ChatScreen] handleSendMessage blocked: pending request state', {
        selectedProfileId: selectedProfile.id,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest.id,
        pendingConversationProfileId,
        trimmedText,
        isSending,
      })
      setChatNotice({
        message: text.chat.requestRequiredComposer,
        tone: 'info',
      })
      return
    }

    if (pendingConversationProfileId === selectedProfile.id) {
      console.debug('[ChatScreen] handleSendMessage blocked: conversation creation already pending', {
        selectedProfileId: selectedProfile.id,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest?.id ?? null,
        pendingConversationProfileId,
        trimmedText,
        isSending,
      })
      return
    }

    if (isSending) {
      console.debug('[ChatScreen] handleSendMessage blocked: already sending', {
        selectedProfileId: selectedProfile.id,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest?.id ?? null,
        pendingConversationProfileId,
        trimmedText,
        isSending,
      })
      return
    }

    setIsSending(true)
    setChatNotice(null)

    let conversationId = activeThreadConversationId

    console.debug('[ChatScreen] initial conversation resolution', {
      selectedProfileId: selectedProfile.id,
      selectedConversationId: selectedConversation?.id ?? null,
      activeConversationId,
      resolvedConversationId,
      activeThreadConversationId,
      pendingRequestId: selectedPendingRequest?.id ?? null,
      pendingConversationProfileId,
      trimmedText,
      finalConversationId: conversationId,
    })

    if (!conversationId) {
      console.debug('[ChatScreen] ensureDirectConversation starting', {
        selectedProfileId: selectedProfile.id,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest?.id ?? null,
        pendingConversationProfileId,
        trimmedText,
      })
      conversationId = await ensureDirectConversation(selectedProfile)

      console.debug('[ChatScreen] ensureDirectConversation finished', {
        selectedProfileId: selectedProfile.id,
        selectedConversationId: selectedConversation?.id ?? null,
        activeConversationId,
        resolvedConversationId,
        activeThreadConversationId,
        pendingRequestId: selectedPendingRequest?.id ?? null,
        pendingConversationProfileId,
        trimmedText,
        ensuredConversationId: conversationId,
      })

      if (!conversationId) {
        console.error('[ChatScreen] conversation resolution failed before send', {
          selectedProfileId: selectedProfile.id,
          selectedConversationId: selectedConversation?.id ?? null,
          activeConversationId,
          resolvedConversationId,
          activeThreadConversationId,
          pendingRequestId: selectedPendingRequest?.id ?? null,
          pendingConversationProfileId,
          trimmedText,
          finalConversationId: null,
        })
        setChatNotice({
          message: text.chat.conversationNotCreated,
          tone: 'error',
        })
        setIsSending(false)
        return
      }

      setActiveConversationId(conversationId)
      setActiveThreadBinding({
        profileId: selectedProfile.id,
        conversationId,
      })
    }

    console.debug('[ChatScreen] final conversation resolution', {
      selectedProfileId: selectedProfile.id,
      selectedConversationId: selectedConversation?.id ?? null,
      activeConversationId,
      resolvedConversationId,
      activeThreadConversationId,
      pendingRequestId: selectedPendingRequest?.id ?? null,
      pendingConversationProfileId,
      trimmedText,
      finalConversationId: conversationId,
    })

    const clientId =
      globalThis.crypto?.randomUUID?.() ??
      `client-${Date.now()}-${Math.floor(Math.random() * 100000)}`
    const clientCreatedAt = new Date().toISOString()
    const optimisticMessage: ConversationMessage = {
      id: `optimistic-${clientId}`,
      conversation_id: conversationId,
      sender_id: currentProfileId,
      message_type: 'text',
      content: trimmedText,
      created_at: clientCreatedAt,
      deleted_at: null,
      client_id: clientId,
      client_created_at: clientCreatedAt,
      delivery_state: 'pending',
    }

    pendingOwnMessageScrollRef.current = true
    setComposerValue('')
    addOptimisticMessage(optimisticMessage)
    console.debug('[ChatScreen] optimistic message added', {
      optimisticMessageId: optimisticMessage.id,
      conversationId,
      optimisticMessageConversationId: optimisticMessage.conversation_id,
      selectedProfileId: selectedProfile.id,
      selectedConversationId: selectedConversation?.id ?? null,
      activeConversationId,
      resolvedConversationId,
      activeThreadConversationId,
      trimmedText,
    })

    console.debug('[ChatScreen] inserting message payload', {
      conversation_id: conversationId,
      sender_id: currentProfileId,
      content: trimmedText,
      message_type: 'text',
    })

    const { data: insertedMessageRow, error } = await supabase
      .from('conversation_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: currentProfileId,
        content: trimmedText,
        message_type: 'text',
      })
      .select('id, conversation_id, sender_id, message_type, content, created_at, deleted_at')
      .single()

    console.debug('[ChatScreen] Supabase insert completed', {
      hasInsertedRow: Boolean(insertedMessageRow),
      insertedMessageId:
        insertedMessageRow && typeof insertedMessageRow === 'object' && 'id' in insertedMessageRow
          ? (insertedMessageRow as { id?: unknown }).id ?? null
          : null,
      error: error ?? null,
    })

    if (error) {
      console.error('[ChatScreen] send message insert failed', error)
      markMessageDeliveryState(optimisticMessage.id, 'failed')
      setChatNotice({
        message: getErrorMessage(error, text.errors.generic),
        tone: 'error',
      })
      setIsSending(false)
      return
    }

    const insertedMessage = parseConversationMessage(insertedMessageRow)
    console.debug('[ChatScreen] parsed inserted message', {
      insertedMessageId: insertedMessage?.id ?? null,
      conversationId: insertedMessage?.conversation_id ?? conversationId,
    })

    if (insertedMessage) {
      mergeIncomingMessage(insertedMessage, optimisticMessage.id)
      console.debug('[ChatScreen] mergeIncomingMessage completed', {
        insertedMessageId: insertedMessage.id,
        optimisticMessageId: optimisticMessage.id,
        conversationId: insertedMessage.conversation_id,
      })
    } else {
      console.error('[ChatScreen] inserted message row could not be parsed', {
        insertedMessageRow,
      })
    }

    setIsSending(false)
    console.debug('[ChatScreen] handleSendMessage completed', {
      selectedProfileId: selectedProfile.id,
      finalConversationId: conversationId,
    })
  }, [
    addOptimisticMessage,
    composerValue,
    currentProfileId,
    ensureDirectConversation,
    activeConversationId,
    activeThreadConversationId,
    getErrorMessage,
    isSending,
    markMessageDeliveryState,
    mergeIncomingMessage,
    resolvedConversationId,
    selectedConversation?.id,
    selectedPendingRequest,
    pendingConversationProfileId,
    selectedProfile,
    text.chat.requestRequiredComposer,
    text.chat.conversationNotCreated,
    text.errors.generic,
    user,
  ])

  const handleSaveProfile = useCallback(
    async (payload: {
      displayName: string
      username: string
      bio: string
      language: 'tr' | 'en'
      theme: ThemeMode
    }) => {
      if (!user || !currentProfileId) return

      setIsSavingProfile(true)
      setSettingsNotice(null)

      try {
        const resolvedUsername = await resolveAvailableUsername(
          payload.username,
          currentProfileId,
          myProfile?.username
        )

        const { error } = await supabase
          .from('profiles')
          .update({
            display_name: payload.displayName.trim() || null,
            username: resolvedUsername.username,
            bio: payload.bio.trim() || null,
            language: payload.language,
            theme: payload.theme,
          })
          .eq('id', currentProfileId)

        if (error) {
          if (error.code === '23505') {
            setSettingsNotice({
              message: text.errors.usernameTaken,
              tone: 'error',
            })
          } else {
            setSettingsNotice({
              message: getErrorMessage(error, text.errors.generic),
              tone: 'error',
            })
          }
          setIsSavingProfile(false)
          return
        }

        setLanguage(payload.language)
        setTheme(payload.theme)
        await loadMessagingData(user)
        setSettingsNotice({
          message: resolvedUsername.adjusted
            ? `${text.settings.profileSaved} ${text.settings.usernameAdjusted}`
            : text.settings.profileSaved,
          tone: 'success',
        })
      } catch (saveError) {
        setSettingsNotice({
          message: getErrorMessage(saveError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setIsSavingProfile(false)
      }
    },
    [
      currentProfileId,
      loadMessagingData,
      myProfile?.username,
      setLanguage,
      setTheme,
      getErrorMessage,
      text.errors.generic,
      text.errors.usernameTaken,
      text.settings.profileSaved,
      text.settings.usernameAdjusted,
      user,
    ]
  )

  const handleUpdateEmail = useCallback(
    async (email: string) => {
      if (!email.trim()) return

      setIsIdentityLoading(true)
      setSettingsNotice(null)

      try {
        const { error } = await supabase.auth.updateUser({ email: email.trim() })

        if (error) {
          setSettingsNotice({
            message: getErrorMessage(error, text.errors.generic),
            tone: 'error',
          })
        } else {
          setSettingsNotice({
            message:
              language === 'tr'
                ? 'Doğrulama e-postası gönderildi. Onay tamamlanmadan e-posta adresiniz değişmez.'
                : 'A verification email was sent. Your address will not change until it is confirmed.',
            tone: 'info',
          })
        }
      } catch (identityError) {
        setSettingsNotice({
          message: getErrorMessage(identityError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setIsIdentityLoading(false)
      }
    },
    [getErrorMessage, language, text.errors.generic]
  )

  const handleUpdatePhone = useCallback(
    async (phone: string) => {
      if (!phone.trim()) return

      setIsIdentityLoading(true)
      setSettingsNotice(null)

      try {
        const { error } = await supabase.auth.updateUser({ phone: phone.trim() })

        if (error) {
          setSettingsNotice({
            message: getErrorMessage(error, text.errors.generic),
            tone: 'error',
          })
        } else {
          setSettingsNotice({
            message:
              language === 'tr'
                ? 'Telefon doğrulaması başlatıldı. Onay tamamlanmadan numaranız güncellenmez.'
                : 'Phone verification was started. Your number will not update until verification is completed.',
            tone: 'info',
          })
        }
      } catch (identityError) {
        setSettingsNotice({
          message: getErrorMessage(identityError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setIsIdentityLoading(false)
      }
    },
    [getErrorMessage, language, text.errors.generic]
  )

  const handleUploadAvatar = useCallback(
    async (file: File) => {
      if (!user || !currentProfileId) return

      if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
        setSettingsNotice({
          message: text.errors.invalidAvatarType,
          tone: 'error',
        })
        return
      }

      if (file.size > MAX_AVATAR_SIZE) {
        setSettingsNotice({
          message: text.errors.avatarTooLarge,
          tone: 'error',
        })
        return
      }

      const extension = avatarExtensionByType[file.type] ?? 'png'
      const path = `${user.id}/avatar-${Date.now()}.${extension}`

      setIsUploadingAvatar(true)
      setSettingsNotice(null)

      try {
        const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, {
          upsert: false,
          cacheControl: '3600',
          contentType: file.type,
        })

        if (uploadError) {
          setSettingsNotice({
            message: getErrorMessage(uploadError, text.errors.generic),
            tone: 'error',
          })
          setIsUploadingAvatar(false)
          return
        }

        const { error: updateError } = await supabase
          .from('profiles')
          .update({ avatar_path: path })
          .eq('id', currentProfileId)

        if (updateError) {
          await supabase.storage.from('avatars').remove([path])
          setSettingsNotice({
            message: getErrorMessage(updateError, text.errors.generic),
            tone: 'error',
          })
          setIsUploadingAvatar(false)
          return
        }

        if (myProfile?.avatar_path && myProfile.avatar_path !== path) {
          const { error: removeError } = await supabase.storage
            .from('avatars')
            .remove([myProfile.avatar_path])

          if (removeError) {
            console.warn('Avatar cleanup failed:', getErrorMessage(removeError, text.errors.generic))
          }
        }

        await loadMessagingData(user)
        setSettingsNotice({
          message: text.settings.avatarUploaded,
          tone: 'success',
        })
        setIsUploadingAvatar(false)
      } catch (uploadError) {
        setSettingsNotice({
          message: getErrorMessage(uploadError, text.errors.generic),
          tone: 'error',
        })
        setIsUploadingAvatar(false)
      }
    },
    [
      currentProfileId,
      getErrorMessage,
      loadMessagingData,
      myProfile?.avatar_path,
      text.errors.avatarTooLarge,
      text.errors.generic,
      text.errors.invalidAvatarType,
      text.settings.avatarUploaded,
      user,
    ]
  )

  const handleSaveNacomPassPreferences = useCallback(
    async (payload: {
      fontStyle: NacomPassFontStyle
      backgroundStyle: NacomPassProfileBackgroundStyle
      surfaceEffect: NacomPassAppSurfaceEffect
    }) => {
      if (!currentProfileId) return

      setIsSavingNacomPassPreferences(true)
      setSettingsNotice(null)

      try {
        const { error } = await supabase.from('nacom_pass_preferences').upsert({
          user_id: currentProfileId,
          font_style: payload.fontStyle,
          profile_background_style: payload.backgroundStyle,
          app_surface_effect: payload.surfaceEffect,
        })

        if (error) {
          setSettingsNotice({
            message: getErrorMessage(error, text.errors.generic),
            tone: 'error',
          })
          return
        }

        if (user) {
          await loadMessagingData(user)
        }

        setSettingsNotice({
          message: text.nacomPass.customizationsSaved,
          tone: 'success',
        })
      } catch (passError) {
        setSettingsNotice({
          message: getErrorMessage(passError, text.errors.generic),
          tone: 'error',
        })
      } finally {
        setIsSavingNacomPassPreferences(false)
      }
    },
    [
      currentProfileId,
      getErrorMessage,
      loadMessagingData,
      text.errors.generic,
      text.nacomPass.customizationsSaved,
      user,
    ]
  )

  const handleRedeemNacomPassCode = useCallback(
    async (code: string) => {
      if (!user || !code.trim()) return

      setIsRedeemingNacomPassCode(true)

      try {
        const { error } = await supabase.rpc('redeem_nacom_pass_code', {
          input_code: code.trim(),
        })

        if (error) {
          showToast(getErrorMessage(error, text.errors.generic), 'error')
          return
        }

        await loadMessagingData(user)
        showToast(text.nacomPass.redeemed, 'success')
      } catch (redeemError) {
        showToast(getErrorMessage(redeemError, text.errors.generic), 'error')
      } finally {
        setIsRedeemingNacomPassCode(false)
      }
    },
    [
      getErrorMessage,
      loadMessagingData,
      showToast,
      text.errors.generic,
      text.nacomPass.redeemed,
      user,
    ]
  )

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut()
    router.replace('/')
  }, [router])

  useEffect(() => {
    let isMounted = true

    async function bootstrap() {
      setIsLoading(true)
      setChatNotice(null)

      const { data, error } = await supabase.auth.getUser()

      if (error || !data.user) {
        router.replace('/')
        return
      }

      if (isMounted) {
        setUser(data.user)
      }

      try {
        await loadMessagingData(data.user)
      } catch (loadError) {
        if (isMounted) {
          setChatNotice({
            message: getErrorMessage(loadError, text.errors.generic),
            tone: 'error',
          })
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void bootstrap()

    return () => {
      isMounted = false
    }
  }, [getErrorMessage, loadMessagingData, router, text.errors.generic])

  useEffect(() => {
    if (!user || !currentProfileId) return

    const touchPresence = async () => {
      await supabase
        .from('profiles')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('id', currentProfileId)
    }

    void touchPresence()
    const intervalId = window.setInterval(() => {
      void touchPresence()
    }, 60000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [currentProfileId, user])

  useEffect(() => {
    if (!user) return

    const refreshRelatedData = () => {
      queueMessagingRefresh(user)
    }

    const handleIncomingMessage = (payload: { new: unknown }) => {
      const incomingMessage = parseConversationMessage(payload.new)

      if (!incomingMessage) {
        return
      }

      if (conversationIdSet.size > 0 && !conversationIdSet.has(incomingMessage.conversation_id)) {
        refreshRelatedData()
        return
      }

      mergeIncomingMessage(incomingMessage)
    }

    const handleUpdatedMessage = (payload: { new: unknown }) => {
      const updatedMessage = parseConversationMessage(payload.new)

      if (!updatedMessage) {
        return
      }

      if (updatedMessage.deleted_at) {
        removeMessage(updatedMessage.id)
        return
      }

      mergeIncomingMessage(updatedMessage)
    }

    const handleDeletedMessage = (payload: { old: unknown }) => {
      const deletedMessageId = parseMessageId(payload.old)

      if (!deletedMessageId) {
        return
      }

      removeMessage(deletedMessageId)
    }

    const handleConversationChange = (payload: { new: unknown }) => {
      const nextConversation = payload.new as Conversation | null

      if (!nextConversation?.id) {
        refreshRelatedData()
        return
      }

      if (conversationIdSet.size > 0 && !conversationIdSet.has(nextConversation.id)) {
        refreshRelatedData()
        return
      }

      setConversations((currentConversations) => {
        const nextConversations = currentConversations.filter(
          (conversation) => conversation.id !== nextConversation.id
        )

        nextConversations.push(nextConversation)
        return nextConversations
      })
    }

    const channel: RealtimeChannel = supabase
      .channel(`private-messaging-${user.id}-${conversationIdsKey || 'empty'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refreshRelatedData)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nacom_pass_memberships' },
        refreshRelatedData
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nacom_pass_preferences' },
        refreshRelatedData
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_requests' }, refreshRelatedData)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversation_messages' },
        handleIncomingMessage
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_messages' },
        handleUpdatedMessage
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'conversation_messages' },
        handleDeletedMessage
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversations' },
        handleConversationChange
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversations' },
        handleConversationChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversation_participants' },
        refreshRelatedData
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversation_preferences' },
        refreshRelatedData
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          refreshRelatedData()
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setChatNotice({
            message: text.errors.generic,
            tone: 'error',
          })
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [
    conversationIdsKey,
    conversationIdSet,
    mergeIncomingMessage,
    queueMessagingRefresh,
    removeMessage,
    text.errors.generic,
    user,
  ])

  useEffect(() => {
    if (myProfile?.language === 'tr' || myProfile?.language === 'en') {
      setLanguage(myProfile.language)
    }

    if (myProfile?.theme === 'light' || myProfile?.theme === 'dark') {
      setTheme(myProfile.theme)
    }
  }, [myProfile?.language, myProfile?.theme, setLanguage, setTheme])

  useEffect(() => {
    setIsLockedSectionUnlocked(false)
    setIsLockedChatAccessModalOpen(false)
    setLockedChatTargetProfileId(null)
    setLockedChatPassword('')
    setLockedChatNotice(null)
  }, [currentProfileId])

  useEffect(() => {
    if (lockedChatsAvailabilityState !== 'available') {
      setIsLockedSectionUnlocked(false)
      setIsLockedChatAccessModalOpen(false)
    }
  }, [lockedChatsAvailabilityState])

  useEffect(() => {
    if (!selectedConversationIsLocked || lockedChatsAvailabilityState === 'available') {
      return
    }

    handleCloseActiveChat()
  }, [handleCloseActiveChat, lockedChatsAvailabilityState, selectedConversationIsLocked])

  useEffect(() => {
    if (!selectedProfile && mobileView === 'thread') {
      setMobileView('inbox')
    }
  }, [mobileView, selectedProfile])

  useEffect(() => {
    if (!selectedProfileId) {
      setActiveThreadBinding(null)
      return
    }

    setActiveThreadBinding((currentBinding) =>
      currentBinding && currentBinding.profileId === selectedProfileId ? currentBinding : null
    )
  }, [selectedProfileId])

  useEffect(() => {
    const activeConversationMessageKeys = Array.from(messagesByConversation.keys())
    const activeVisibleMessageKeys = Array.from(visibleMessagesByConversation.keys())
    const activeConversationMessageCount = activeThreadConversationId
      ? (messagesByConversation.get(activeThreadConversationId) ?? []).length
      : 0
    const activeVisibleMessageCount = activeThreadConversationId
      ? (visibleMessagesByConversation.get(activeThreadConversationId) ?? []).length
      : 0
    const activeClearedAt = activeThreadConversationId
      ? myConversationParticipantMap.get(activeThreadConversationId)?.cleared_at ?? null
      : null

    console.debug('[ChatScreen][Debug] resolved chat/message state', {
      selectedProfileId,
      selectedConversationId: selectedConversation?.id ?? null,
      activeConversationId,
      resolvedConversationId,
      activeThreadConversationId,
      pendingRequestId: selectedPendingRequest?.id ?? null,
      pendingConversationProfileId,
      selectedMessagesLength: selectedMessages.length,
      activeConversationMessageCount,
      activeVisibleMessageCount,
      activeClearedAt,
      messageConversationKeys: activeConversationMessageKeys,
      visibleMessageConversationKeys: activeVisibleMessageKeys,
    })
  }, [
    activeConversationId,
    activeThreadConversationId,
    messagesByConversation,
    myConversationParticipantMap,
    pendingConversationProfileId,
    resolvedConversationId,
    selectedMessages.length,
    selectedConversation?.id,
    selectedPendingRequest?.id,
    selectedProfileId,
    visibleMessagesByConversation,
  ])

  useEffect(() => {
    console.debug('[ChatScreen][Debug] MessageList props', {
      resolvedConversationId: activeThreadConversationId,
      selectedConversationId: selectedConversation?.id ?? null,
      activeConversationId,
      selectedMessagesLength: selectedMessages.length,
      hasSelectedProfile: Boolean(selectedProfile),
      hasConversation: hasActiveConversation,
      isOpeningConversation: isOpeningSelectedConversation,
      isLoading,
    })
  }, [
    activeConversationId,
    activeThreadConversationId,
    hasActiveConversation,
    isLoading,
    isOpeningSelectedConversation,
    selectedConversation?.id,
    selectedMessages.length,
    selectedProfile,
  ])

  useEffect(() => {
    if (isSending || !activeThreadConversationId) {
      return
    }

    console.debug('[ChatScreen][Debug] selectedMessages length after send/update', {
      resolvedConversationId: activeThreadConversationId,
      selectedMessagesLength: selectedMessages.length,
    })
  }, [activeThreadConversationId, isSending, selectedMessages.length])

  useEffect(() => {
    if (!selectedProfile) {
      setActiveConversationId(null)
      setActiveThreadBinding(null)
      return
    }

    if (selectedConversation?.id) {
      setActiveConversationId((currentActiveConversationId) =>
        currentActiveConversationId === selectedConversation.id
          ? currentActiveConversationId
          : selectedConversation.id
      )
      setActiveThreadBinding((currentBinding) =>
        currentBinding?.profileId === selectedProfile.id &&
        currentBinding.conversationId === selectedConversation.id
          ? currentBinding
          : {
              profileId: selectedProfile.id,
              conversationId: selectedConversation.id,
            }
      )
    }
  }, [selectedConversation?.id, selectedProfile])

  useEffect(() => {
    if (!selectedProfileId) {
      return
    }

    if (!profileMap.has(selectedProfileId)) {
      setSelectedProfileId(null)
    }
  }, [profileMap, selectedProfileId])

  useEffect(() => {
    if (
      resolvedConversationId &&
      pendingConversationProfileId &&
      pendingConversationProfileId === selectedProfile?.id
    ) {
      setPendingConversationProfileId(null)
    }
  }, [pendingConversationProfileId, resolvedConversationId, selectedProfile?.id])

  useEffect(() => {
    if (
      !resolvedConversationId ||
      resolvedConversation?.kind !== 'direct' ||
      !currentProfileId ||
      !mySelectedConversationParticipant ||
      !lastMessage
    ) {
      return
    }

    const isDesktopThreadVisible =
      typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches
    const isThreadVisible = mobileView === 'thread' || isDesktopThreadVisible

    if (!isThreadVisible) {
      return
    }

    const latestMessageTimestamp = getMessageTimestampValue(lastMessage)
    const currentLastReadValue = getTimestampValue(mySelectedConversationParticipant.last_read_at)

    if (
      latestMessageTimestamp === 0 ||
      currentLastReadValue >= latestMessageTimestamp ||
      pendingReadReceiptRef.current[resolvedConversationId] === lastMessage.created_at
    ) {
      return
    }

    pendingReadReceiptRef.current[resolvedConversationId] = lastMessage.created_at

    setParticipants((currentParticipants) =>
      currentParticipants.map((participant) => {
        if (
          participant.conversation_id !== resolvedConversationId ||
          participant.user_id !== currentProfileId
        ) {
          return participant
        }

        return getTimestampValue(participant.last_read_at) >= latestMessageTimestamp
          ? participant
          : {
              ...participant,
              last_read_at: lastMessage.created_at,
            }
      })
    )

    void supabase
      .from('conversation_participants')
      .update({ last_read_at: lastMessage.created_at })
      .eq('conversation_id', resolvedConversationId)
      .eq('user_id', currentProfileId)
      .is('left_at', null)
      .then(({ error }) => {
        if (error) {
          console.warn('Conversation read marker could not be updated:', error)
          delete pendingReadReceiptRef.current[resolvedConversationId]
        }
      })
  }, [
    currentProfileId,
    lastMessage,
    mobileView,
    mySelectedConversationParticipant,
    resolvedConversation?.kind,
    resolvedConversationId,
  ])

  useEffect(() => {
    const container = threadScrollRef.current
    const conversationId = resolvedConversationId
    const messageCount = selectedMessages.length
    const conversationChanged = previousConversationIdRef.current !== conversationId
    const messageCountIncreased = messageCount > previousMessageCountRef.current
    const shouldForceScroll =
      conversationChanged || (messageCountIncreased && pendingOwnMessageScrollRef.current)
    const shouldAutoScroll =
      messageCountIncreased &&
      Boolean(container) &&
      !conversationChanged &&
      !pendingOwnMessageScrollRef.current &&
      !isComposerFocusedRef.current &&
      isThreadNearBottomRef.current

    if (shouldForceScroll) {
      scrollThreadToBottom(conversationChanged ? 'auto' : 'smooth', true)
    } else if (shouldAutoScroll) {
      scrollThreadToBottom('smooth')
    }

    previousConversationIdRef.current = conversationId
    previousMessageCountRef.current = messageCount
    pendingOwnMessageScrollRef.current = false
  }, [
    scrollThreadToBottom,
    resolvedConversationId,
    selectedMessages,
  ])

  const advancedChatActionsEnabled = !CHAT_RESCUE_DISABLE_ADVANCED_FEATURES

  return (
    <main className="h-[100dvh] min-h-[100dvh] overflow-hidden px-1.5 py-1.5 sm:px-2 sm:py-2 lg:px-2.5 lg:py-2.5 xl:px-3 xl:py-3">
      <ToastStack items={toasts} />
      <AnimatePresence>
        {isAppMenuOpen ? (
          <AppMenuSheet
            key="app-menu"
            language={language}
            title={menuPanelTitle}
            subtitle={menuPanelSubtitle}
            profile={myProfile}
            avatarUrl={myProfile ? avatarUrls[myProfile.id] : null}
            membership={myNacomPassMembership}
            onClose={() => setIsAppMenuOpen(false)}
            onOpenProfile={() => openSettingsPanel('profile')}
            onOpenSettings={() => openSettingsPanel('appearance')}
            onOpenNacomPass={handleOpenNacomPassPanel}
            onSignOut={() => void handleSignOut()}
            labels={{
              profile: menuProfileLabel,
              settings: menuSettingsLabel,
              nacomPass: menuPassLabel,
              signOut: text.common.signOut,
            }}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {!CHAT_RESCUE_DISABLE_ADVANCED_FEATURES && isLockedChatAccessModalOpen ? (
          <LockedChatModal
            key="locked-chat-modal"
            language={language}
            password={lockedChatPassword}
            notice={lockedChatNotice}
            title={lockedModalTitle}
            description={lockedModalDescription}
            placeholder={lockedModalPlaceholder}
            unlockLabel={lockedModalUnlockLabel}
            cancelLabel={lockedModalCancelLabel}
            onChangePassword={setLockedChatPassword}
            onClose={() => {
              setIsLockedChatAccessModalOpen(false)
              setLockedChatTargetProfileId(null)
              setLockedChatPassword('')
              setLockedChatNotice(null)
            }}
            onUnlock={handleUnlockLockedChat}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {!CHAT_RESCUE_DISABLE_ADVANCED_FEATURES &&
        lockedChatsAvailabilityState === 'expired' &&
        lockedConversationItems.length > 0 &&
        !isLoading ? (
          <LockedChatsDowngradeModal
            key="locked-chats-downgrade-modal"
            language={language}
            title={lockedChatsExpiredTitle}
            description={lockedChatsExpiredDescription}
            keepSetupLabel={lockedChatsExpiredKeepSetupLabel}
            removeSetupLabel={lockedChatsExpiredRemoveSetupLabel}
            pending={isResolvingLockedChatsDowngrade}
            onKeepSetup={() => void handleResolveLockedChatsDowngrade('unlock_chats')}
            onRemoveSetup={() => void handleResolveLockedChatsDowngrade('remove_lock_setup')}
          />
        ) : null}
      </AnimatePresence>

      <div className="mx-auto w-full max-w-[2040px]">
        <div className="grid h-[calc(100dvh-0.75rem)] min-h-[calc(100dvh-0.75rem)] gap-2 sm:h-[calc(100dvh-1rem)] sm:min-h-[calc(100dvh-1rem)] sm:gap-2.5 lg:h-[calc(100dvh-1.25rem)] lg:min-h-[calc(100dvh-1.25rem)] xl:grid-cols-[430px_minmax(0,1fr)] 2xl:grid-cols-[460px_minmax(0,1fr)]">
          <div className={`min-h-0 ${isMobileThreadView ? 'hidden xl:block' : 'block'}`}>
            <ChatSidebar
              language={language}
              labels={{
                appName: text.common.appName,
                title: text.chat.sidebarTitle,
                subtitle: text.chat.sidebarSubtitle,
                directoryLabel: text.chat.directoryLabel,
                searchPlaceholder: text.chat.searchPlaceholder,
                conversationEmptyLabel: hasActiveSearch
                  ? text.chat.emptySearch
                  : text.chat.emptyConversationList,
                conversationsLabel: text.chat.sidebarTitle,
                favoritesLabel: language === 'tr' ? 'Favoriler' : 'Favorites',
                favoritesEmpty:
                  language === 'tr'
                    ? 'Henüz favori kısayol görünmüyor.'
                    : 'No favorite shortcuts yet.',
                existingConversation: text.chat.existingConversation,
                secureSession: text.chat.secureSession,
                requestsTitle: text.chat.requestsTitle,
                requestsEmpty: text.chat.requestsEmpty,
                requestIncoming: text.chat.requestIncoming,
                requestOutgoing: text.chat.requestOutgoing,
                requestSend: text.chat.requestSend,
                requestAccept: text.chat.requestAccept,
                requestReject: text.chat.requestReject,
                requestCancel: text.chat.requestCancel,
                requestIncomingHint: text.chat.requestIncomingHint,
                requestOutgoingHint: text.chat.requestOutgoingHint,
                privateSearchTitle: text.chat.privateSearchTitle,
                privateSearchDescription: text.chat.privateSearchDescription,
                privateSearchPlaceholder: text.chat.privateSearchPlaceholder,
                privateSearchAction: text.chat.privateSearchAction,
                privateSearchHint: text.chat.privateSearchHint,
                privateSearchEmpty: text.chat.privateSearchEmpty,
                privateSearchResult: text.chat.privateSearchResult,
                privateSearchLocked: text.chat.privateSearchLocked,
              }}
              currentMembership={myNacomPassMembership}
              currentPreferences={myNacomPassPreferences}
              directoryItems={filteredDirectoryItems}
              requestItems={pendingRequestItems}
              conversationItems={sidebarConversationItems}
              favoriteItems={advancedChatActionsEnabled ? favoriteItems : []}
              lockedItems={advancedChatActionsEnabled ? filteredLockedConversationItems : []}
              favoriteConversationIds={
                advancedChatActionsEnabled ? Array.from(favoriteConversationIdSet) : []
              }
              favoriteActionConversationId={favoriteActionConversationId}
              lockedItemsCount={advancedChatActionsEnabled ? lockedConversationItems.length : 0}
              lockedProfileIds={advancedChatActionsEnabled ? Array.from(lockedProfileIdSet) : []}
              reopenableProfileIds={Array.from(reusableRelationshipProfileIdSet)}
              isLockedSectionUnlocked={
                advancedChatActionsEnabled ? isLockedSectionUnlocked : false
              }
              lockedChatPasswordConfigured={
                advancedChatActionsEnabled ? lockedChatPasswordConfigured : false
              }
              selectedProfileId={selectedProfileId}
              searchValue={searchValue}
              onSearchChange={setSearchValue}
              onSelectProfile={handleSelectProfile}
              onOpenLockedProfile={handleSelectProfile}
              onOpenLockedSection={() => setIsAppMenuOpen(true)}
              onToggleFavoriteConversation={
                advancedChatActionsEnabled
                  ? (conversationId) => void handleToggleFavoriteConversation(conversationId)
                  : undefined
              }
              onSendChatRequest={(profileId) => void handleCreateChatRequest(profileId)}
              onAcceptRequest={(requestId) => void handleRespondToRequest(requestId, 'accepted')}
              onRejectRequest={(requestId) => void handleRespondToRequest(requestId, 'rejected')}
              onCancelRequest={(requestId) => void handleCancelChatRequest(requestId)}
              onOpenMenu={() => setIsAppMenuOpen(true)}
              onOpenLockedChatsInfo={handleOpenNacomPassPanel}
              showAdvancedSections={advancedChatActionsEnabled}
              avatarUrls={avatarUrls}
              membershipsByUserId={membershipsByUserId}
              summary={{
                requests: pendingRequestItems.length,
                conversations: sidebarConversationItems.length,
              }}
              privateSearchValue={privateSearchValue}
              onPrivateSearchChange={setPrivateSearchValue}
              onPrivateSearchSubmit={() => void handlePrivateSearch()}
              privateSearchLoading={isPrivateSearchLoading}
              privateSearchMessage={privateSearchMessage}
              privateSearchResult={resolvedPrivateSearchResult}
              requestActionKey={requestActionKey}
              currentProfileId={currentProfileId}
            />
          </div>

          <section
            className={`app-main-shell relative h-full min-h-0 flex-col overflow-hidden ${isMobileThreadView ? 'flex' : 'hidden'} xl:flex ${myAppThemeClass} ${myAppGlowClass} ${selectedProfile ? 'app-main-shell-open' : 'app-main-shell-closed'}`.trim()}
          >
            <AnimatePresence mode="wait" initial={false}>
              {selectedProfile ? (
                <motion.div
                  key={`thread-${selectedProfile.id}`}
                  initial={{ opacity: 0, x: 26, scale: 0.992 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 22, scale: 0.992 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <ChatHeader
                    profile={selectedProfile}
                    avatarUrl={selectedProfile ? avatarUrls[selectedProfile.id] : null}
                    language={language}
                    membership={selectedProfile ? nacomPassMembershipMap.get(selectedProfile.id) ?? null : null}
                    preferences={selectedProfile ? nacomPassPreferencesMap.get(selectedProfile.id) ?? null : null}
                    appThemeClass={myAppThemeClass}
                    appGlowClass={myAppGlowClass}
                    hasConversation={hasActiveConversation}
                    labels={{
                      conversationWith: text.chat.conversationWith,
                      unknownPresence: text.chat.unknownPresence,
                      conversationReady: text.chat.conversationReady,
                      conversationNotCreated: text.chat.conversationNotCreated,
                      conversationActions: conversationActionsLabel,
                      favoriteConversation: addFavoriteLabel,
                      unfavoriteConversation: removeFavoriteLabel,
                      lockConversation: moveToLockedChatsLabel,
                      unlockConversation: removeFromLockedChatsLabel,
                      lockedChatsUpgrade:
                        language === 'tr'
                          ? 'Nacom Pass ile kilitli alanı aç'
                          : 'Unlock locked chats with Nacom Pass',
                      clearConversation: clearConversationLabel,
                      clearingConversation: clearingConversationLabel,
                      deleteConversation: deleteConversationLabel,
                      deletingConversation: deletingConversationLabel,
                      lastActivity: text.chat.lastActivity,
                      noBio: text.chat.noBio,
                      backToInbox: text.chat.backToInbox,
                      closeConversation: closeConversationLabel,
                    }}
                    lastMessageAt={lastMessage?.created_at ?? null}
                    onToggleFavoriteConversation={
                      advancedChatActionsEnabled && resolvedConversationId
                        ? () => void handleToggleFavoriteConversation(resolvedConversationId)
                        : undefined
                    }
                    onToggleLockConversation={
                      advancedChatActionsEnabled && resolvedConversationId
                        ? () => void handleToggleConversationLock()
                        : undefined
                    }
                    onClearConversation={
                      advancedChatActionsEnabled && resolvedConversationId
                        ? () => void handleClearConversation()
                        : undefined
                    }
                    onDeleteConversation={
                      advancedChatActionsEnabled
                        ? () => void handleDeleteConversation()
                        : undefined
                    }
                    onOpenNacomPass={handleOpenNacomPassPanel}
                    onCloseConversation={handleCloseActiveChat}
                    isFavoriteConversation={
                      advancedChatActionsEnabled ? selectedConversationIsFavorite : false
                    }
                    isFavoriteConversationPending={
                      advancedChatActionsEnabled &&
                      resolvedConversationId === favoriteActionConversationId
                    }
                    isLockedConversation={
                      advancedChatActionsEnabled ? selectedConversationIsLocked : false
                    }
                    isLockConversationPending={
                      advancedChatActionsEnabled &&
                      resolvedConversationId === lockActionConversationId
                    }
                    canManageLockedChats={advancedChatActionsEnabled && myMembershipRank >= 2}
                    isClearingConversation={advancedChatActionsEnabled && isClearingConversation}
                    isDeletingConversation={advancedChatActionsEnabled && isDeletingConversation}
                    showMobileBackButton={isMobileThreadView}
                    onMobileBack={() => setMobileView('inbox')}
                  />

                  <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2 sm:gap-3 sm:p-3.5 lg:p-4">
                    {chatNotice ? (
                      <div className="shrink-0">
                        <NoticeBanner message={chatNotice.message} tone={chatNotice.tone} />
                      </div>
                    ) : null}

                    <div
                      className={`thread-surface relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[26px] ${myAppThemeClass} ${myAppGlowClass}`.trim()}
                    >
                      <div
                        ref={setThreadScrollContainer}
                        onScroll={handleThreadScroll}
                        className="soft-scrollbar overscroll-contain relative min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-5 sm:py-6"
                      >
                        <MessageList
                          language={language}
                          messages={selectedMessages}
                          currentUserId={currentProfileId}
                          profiles={profileMap}
                          labels={{
                            you: text.chat.you,
                            sent: text.chat.sent,
                            delivered: text.chat.delivered,
                            seen: text.chat.seen,
                            sending: text.chat.sending,
                            sendFailed: text.chat.sendFailed,
                            unknownUser: text.chat.unknownUser,
                            noMessages: text.chat.noMessages,
                            selectContact: text.chat.selectContact,
                            noConversationReady:
                              !CHAT_RESCUE_MODE &&
                              selectedProfile &&
                              !hasActiveConversation &&
                              selectedPendingRequest
                                ? text.chat.requestRequiredComposer
                                : text.chat.noConversationReady,
                            loading: text.common.loading,
                            today: text.chat.today,
                          }}
                          emptyState={emptyChatState}
                          isLoading={isLoading}
                          isOpeningConversation={isOpeningSelectedConversation}
                          hasSelectedProfile={Boolean(selectedProfile)}
                          hasConversation={hasActiveConversation}
                          membershipsByUserId={membershipsByUserId}
                          messageStatuses={selectedOutgoingMessageStatuses}
                        />
                      </div>
                    </div>

                    <div className="shrink-0">
                      <Composer
                        value={composerValue}
                        placeholder={
                          !selectedProfile
                            ? text.chat.selectContact
                            : hasActiveConversation
                              ? text.chat.composerPlaceholder
                              : selectedPendingRequest && !CHAT_RESCUE_MODE
                                ? text.chat.requestRequiredComposer
                                : text.chat.noConversationReady
                        }
                        hint={
                          hasActiveConversation
                            ? text.chat.messageInputHint
                            : !CHAT_RESCUE_MODE &&
                                selectedPendingRequest?.target_id === currentProfileId
                              ? text.chat.requestIncomingHint
                              : selectedPendingRequest && !CHAT_RESCUE_MODE
                                ? text.chat.requestRequiredComposer
                                : text.chat.noConversationReady
                        }
                        disabled={
                          !selectedProfile ||
                          !user ||
                          !currentProfileId ||
                          (Boolean(selectedPendingRequest) && !CHAT_RESCUE_MODE) ||
                          pendingConversationProfileId === selectedProfile?.id
                        }
                        sending={isSending}
                        sendLabel={text.chat.send}
                        sendingLabel={text.chat.sending}
                        recipientName={selectedProfile ? getProfileName(selectedProfile) : null}
                        errorMessage={chatNotice?.tone === 'error' ? chatNotice.message : ''}
                        onChange={setComposerValue}
                        onSubmit={() => void handleSendMessage()}
                        onFocus={handleComposerFocus}
                        onBlur={handleComposerBlur}
                      />
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="chat-closed"
                  initial={{ opacity: 0, x: 18, scale: 0.994 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -12, scale: 0.994 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="relative flex min-h-0 flex-1 flex-col p-2 sm:p-3.5 lg:p-4"
                >
                  {chatNotice ? (
                    <div className="mb-3 shrink-0">
                      <NoticeBanner message={chatNotice.message} tone={chatNotice.tone} />
                    </div>
                  ) : null}
                  <ClosedChatState
                    language={language}
                    title={emptyChatState.title}
                    description={emptyChatState.description}
                    hint={emptyChatState.hint}
                    welcomeName={welcomeName}
                    favoritesCount={favoriteItems.length}
                    conversationCount={filteredConversationItems.length}
                    lockedEnabled={advancedChatActionsEnabled && myMembershipRank >= 2}
                    onOpenMenu={() => setIsAppMenuOpen(true)}
                    onOpenNacomPass={handleOpenNacomPassPanel}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>

      <SettingsPanel
        isOpen={isSettingsOpen}
        initialSection={settingsInitialSection}
        profile={myProfile}
        avatarUrl={myProfile ? avatarUrls[myProfile.id] : null}
        language={language}
        theme={theme}
        currentEmail={user?.email ?? null}
        currentPhone={user?.phone ?? null}
        notice={settingsNotice}
        passMembership={myNacomPassMembership}
        passPreferences={myNacomPassPreferences}
        labels={{
          ...text.settings,
          close: text.common.close,
          loading: text.common.loading,
          save: text.common.save,
          cancel: text.common.cancel,
          notSet: text.common.notSet,
          language: text.common.language,
          languageTurkish: text.common.languageTurkish,
          languageEnglish: text.common.languageEnglish,
          theme: text.common.theme,
          dark: text.common.dark,
          light: text.common.light,
        }}
        passLabels={text.nacomPass}
        saving={isSavingProfile}
        identityLoading={isIdentityLoading}
        uploadLoading={isUploadingAvatar}
        canManageLockedChats={advancedChatActionsEnabled && myMembershipRank >= 2}
        lockedChatPasswordConfigured={lockedChatPasswordConfigured}
        lockedChatPasswordSaving={advancedChatActionsEnabled && isSavingLockedChatPassword}
        lockedChatsAvailabilityState={lockedChatsAvailabilityState}
        onClose={() => setIsSettingsOpen(false)}
        onOpenNacomPass={handleOpenNacomPassPanel}
        onSaveLockedChatPassword={handleSaveLockedChatPassword}
        onSaveProfile={handleSaveProfile}
        onUpdateEmail={handleUpdateEmail}
        onUpdatePhone={handleUpdatePhone}
        onUploadAvatar={handleUploadAvatar}
        onSignOut={() => void handleSignOut()}
        signOutLabel={text.common.signOut}
        signOutDescription={text.chat.signOutDescription}
        sessionBadge={text.chat.secureSession}
      />

      <NacomPassModal
        isOpen={isNacomPassOpen}
        language={language}
        currentMembership={myNacomPassMembership}
        currentPreferences={myNacomPassPreferences}
        redeeming={isRedeemingNacomPassCode}
        savingPreferences={isSavingNacomPassPreferences}
        labels={{
          ...text.nacomPass,
          close: text.common.close,
        }}
        onClose={() => setIsNacomPassOpen(false)}
        onRedeemCode={handleRedeemNacomPassCode}
        onSavePreferences={handleSaveNacomPassPreferences}
      />
    </main>
  )
}

function AppMenuSheet({
  language,
  title,
  subtitle,
  profile,
  avatarUrl,
  membership,
  labels,
  onClose,
  onOpenProfile,
  onOpenSettings,
  onOpenNacomPass,
  onSignOut,
}: {
  language: 'tr' | 'en'
  title: string
  subtitle: string
  profile: Profile | null
  avatarUrl: string | null
  membership: NacomPassMembership | null
  labels: {
    profile: string
    settings: string
    nacomPass: string
    signOut: string
  }
  onClose: () => void
  onOpenProfile: () => void
  onOpenSettings: () => void
  onOpenNacomPass: () => void
  onSignOut: () => void
}) {
  const profileName = profile ? getProfileName(profile) : 'Nacom VMSG'

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[90] bg-[rgba(3,8,18,0.68)] backdrop-blur-[10px]"
    >
      <button type="button" onClick={onClose} className="absolute inset-0" aria-label={title} />
      <motion.aside
        initial={{ opacity: 0, x: -28 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -24 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="app-menu-sheet absolute left-0 top-0 h-full w-full max-w-[420px] overflow-y-auto border-r border-[color:var(--border-soft)] px-4 py-4 shadow-[var(--shadow-large)] sm:px-5 sm:py-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <BrandMark label="NACOM VMSG" caption={title} compact />
            <p className="mt-4 text-sm leading-7 text-[color:var(--text-secondary)]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="secondary-button min-h-10 rounded-[14px] px-3 text-xs"
          >
            {language === 'tr' ? 'Kapat' : 'Close'}
          </button>
        </div>

        <div className="app-menu-profile-card mt-6 rounded-[28px] p-4">
          <div className="flex items-center gap-4">
            <Avatar name={profileName} src={avatarUrl} size="lg" />
            <div className="min-w-0">
              <NacomPassIdentity
                name={profileName}
                membership={membership}
                language={language}
                size="lg"
                showTier
                className="max-w-full"
              />
              <p className="mt-2 truncate text-sm text-[color:var(--text-secondary)]">
                {profile ? `@${profile.username}` : 'nacom'}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onSignOut}
              className="secondary-button min-h-10 rounded-[14px] px-4 text-xs"
            >
              {labels.signOut}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3">
          <AppMenuItem
            title={labels.profile}
            description={
              language === 'tr'
                ? 'Kimliğinizi ve görünen bilgilerinizi yönetin.'
                : 'Manage your identity and visible profile information.'
            }
            onClick={onOpenProfile}
          />
          <AppMenuItem
            title={labels.settings}
            description={
              language === 'tr'
                ? 'Tema, dil ve oturum davranışlarını düzenleyin.'
                : 'Adjust theme, language, and session behavior.'
            }
            onClick={onOpenSettings}
          />
          <AppMenuItem
            title={labels.nacomPass}
            description={
              language === 'tr'
                ? 'Premium üyelik akışını ayrı bir hedef olarak açın.'
                : 'Open the premium membership experience as a separate destination.'
            }
            onClick={onOpenNacomPass}
          />
        </div>
      </motion.aside>
    </motion.div>
  )
}

function AppMenuItem({
  title,
  description,
  onClick,
}: {
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="app-menu-item rounded-[24px] border border-[color:var(--border-soft)] p-4 text-left"
    >
      <p className="text-sm font-semibold text-[color:var(--text-primary)]">{title}</p>
      <p className="mt-2 text-xs leading-6 text-[color:var(--text-secondary)]">{description}</p>
    </button>
  )
}

function ClosedChatState({
  language,
  title,
  description,
  hint,
  welcomeName,
  favoritesCount,
  conversationCount,
  lockedEnabled,
  onOpenMenu,
  onOpenNacomPass,
}: {
  language: 'tr' | 'en'
  title: string
  description: string
  hint: string
  welcomeName: string
  favoritesCount: number
  conversationCount: number
  lockedEnabled: boolean
  onOpenMenu: () => void
  onOpenNacomPass: () => void
}) {
  return (
    <div className="chat-closed-shell relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[30px] border border-[color:var(--border-soft)] px-5 py-6 sm:px-7 sm:py-7">
      <div className="chat-closed-glow" />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[color:var(--text-muted)]">
            NACOM
          </p>
          <h2 className="mt-4 max-w-3xl text-[2.2rem] font-semibold tracking-[-0.05em] text-[color:var(--text-primary)] sm:text-[3rem]">
            {title}
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-[color:var(--text-secondary)]">
            {description}
          </p>
          <p className="mt-4 max-w-xl text-xs leading-6 text-[color:var(--text-muted)]">{hint}</p>
        </div>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="chat-closed-card rounded-[24px] p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
              {language === 'tr' ? 'Durum' : 'Status'}
            </p>
            <p className="mt-3 text-lg font-semibold text-[color:var(--text-primary)]">
              {language === 'tr'
                ? `${welcomeName} için sohbet alanı hazır`
                : `Chat space is ready for ${welcomeName}`}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <ClosedMetric
                label={language === 'tr' ? 'Favoriler' : 'Favorites'}
                value={favoritesCount}
              />
              <ClosedMetric
                label={language === 'tr' ? 'Sohbetler' : 'Conversations'}
                value={conversationCount}
              />
              <ClosedMetric
                label={language === 'tr' ? 'Kilitli alan' : 'Locked area'}
                value={lockedEnabled ? 1 : 0}
              />
            </div>
          </div>

          <div className="chat-closed-actions grid gap-3">
            <button
              type="button"
              onClick={onOpenMenu}
              className="secondary-button min-h-12 rounded-[18px] px-4 text-sm"
            >
              {language === 'tr' ? 'Profili ve ayarları aç' : 'Open profile and settings'}
            </button>
            <button
              type="button"
              onClick={onOpenNacomPass}
              className="primary-button min-h-12 rounded-[18px] px-4 text-sm"
            >
              {lockedEnabled
                ? language === 'tr'
                  ? 'Kilitli sohbetlerini yönet'
                  : 'Manage your locked chats'
                : language === 'tr'
                  ? 'Nacom Pass ile kilitli alanları aç'
                  : 'Unlock locked areas with Nacom Pass'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ClosedMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[20px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[color:var(--text-muted)]">
        {label}
      </p>
      <p className="mt-2 text-lg font-semibold text-[color:var(--text-primary)]">{value}</p>
    </div>
  )
}

function LockedChatModal({
  language,
  password,
  notice,
  title,
  description,
  placeholder,
  unlockLabel,
  cancelLabel,
  onChangePassword,
  onClose,
  onUnlock,
}: {
  language: 'tr' | 'en'
  password: string
  notice: NoticeState | null
  title: string
  description: string
  placeholder: string
  unlockLabel: string
  cancelLabel: string
  onChangePassword: (value: string) => void
  onClose: () => void
  onUnlock: () => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[95] bg-[rgba(2,8,18,0.76)] backdrop-blur-[12px]"
    >
      <button type="button" onClick={onClose} className="absolute inset-0" aria-label={cancelLabel} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.99 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="locked-chat-modal-shell relative z-10 w-full max-w-[460px] rounded-[30px] border border-[color:var(--border-soft)] p-5 sm:p-6"
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
            {title}
          </p>
          <h3 className="mt-4 text-[1.7rem] font-semibold tracking-[-0.04em] text-[color:var(--text-primary)]">
            {language === 'tr' ? 'Ortak uygulama parolanı gir' : 'Enter your shared app password'}
          </h3>
          <p className="mt-3 text-sm leading-7 text-[color:var(--text-secondary)]">{description}</p>

          <div className="mt-5 rounded-[22px] border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs leading-6 text-[color:var(--text-secondary)]">
              {language === 'tr'
                ? 'Doğru parola girildiğinde kilitli sohbetlerin bu oturum için görünür olur.'
                : 'Once the password is verified, your locked chats become visible for this session.'}
            </p>
            <input
              type="password"
              value={password}
              onChange={(event) => onChangePassword(event.target.value)}
              placeholder={placeholder}
              className="input-field mt-4"
            />
            {notice ? (
              <div className="mt-4">
                <NoticeBanner message={notice.message} tone={notice.tone} />
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClose}
              className="secondary-button min-h-11 rounded-[16px] px-4 text-sm"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onUnlock}
              className="primary-button min-h-11 rounded-[16px] px-4 text-sm"
            >
              {unlockLabel}
            </button>
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}

function LockedChatsDowngradeModal({
  language,
  title,
  description,
  keepSetupLabel,
  removeSetupLabel,
  pending,
  onKeepSetup,
  onRemoveSetup,
}: {
  language: 'tr' | 'en'
  title: string
  description: string
  keepSetupLabel: string
  removeSetupLabel: string
  pending: boolean
  onKeepSetup: () => void
  onRemoveSetup: () => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[96] bg-[rgba(2,8,18,0.82)] backdrop-blur-[12px]"
    >
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.99 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="locked-chat-modal-shell relative z-10 w-full max-w-[520px] rounded-[30px] border border-[color:var(--border-soft)] p-5 sm:p-6"
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
            {language === 'tr' ? 'Kilitli sohbetler' : 'Locked chats'}
          </p>
          <h3 className="mt-4 text-[1.7rem] font-semibold tracking-[-0.04em] text-[color:var(--text-primary)]">
            {title}
          </h3>
          <p className="mt-3 text-sm leading-7 text-[color:var(--text-secondary)]">{description}</p>

          <div className="mt-5 grid gap-3">
            <button
              type="button"
              onClick={onKeepSetup}
              disabled={pending}
              className="secondary-button min-h-12 rounded-[18px] px-4 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? '...' : keepSetupLabel}
            </button>
            <button
              type="button"
              onClick={onRemoveSetup}
              disabled={pending}
              className="primary-button min-h-12 rounded-[18px] px-4 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? '...' : removeSetupLabel}
            </button>
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}
