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
import { useRouter } from 'next/navigation'
import { RealtimeChannel, User } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import {
  ChatRequestListItem,
  ChatRequest,
  Conversation,
  ConversationMessage,
  ConversationParticipant,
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
import { getNacomPassAppGlowClass, getNacomPassAppThemeClass } from '../../lib/nacom-pass'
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

const MESSAGE_RECONCILIATION_WINDOW_MS = 15_000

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
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [chatRequests, setChatRequests] = useState<ChatRequest[]>([])
  const [nacomPassMemberships, setNacomPassMemberships] = useState<NacomPassMembership[]>([])
  const [nacomPassPreferences, setNacomPassPreferences] = useState<NacomPassPreferences[]>([])
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string | null>>({})
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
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
  const [isDeletingConversation, setIsDeletingConversation] = useState(false)
  const [pendingConversationProfileId, setPendingConversationProfileId] = useState<string | null>(
    null
  )
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isNacomPassOpen, setIsNacomPassOpen] = useState(false)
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
  const deleteConversationLabel = 'Sohbeti sil'
  const deletingConversationLabel = language === 'tr' ? 'Siliniyor...' : 'Deleting...'
  const deleteConversationConfirmMessage =
    language === 'tr'
      ? 'Bu sohbeti silmek istediğinizden emin misiniz? Sohbet yalnızca sizin listenizden kaldırılır.'
      : 'Are you sure you want to delete this chat? It will only be removed from your list.'
  const deleteConversationSuccessMessage =
    language === 'tr'
      ? 'Sohbet listenizden kaldırıldı.'
      : 'The chat was removed from your list.'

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
      title: language === 'tr' ? `${welcomeName}, hoş geldin` : `Welcome back, ${welcomeName}`,
      description:
        language === 'tr'
          ? 'Sohbetlerini soldaki listeden seçebilir veya özel arama ile yeni bir bağlantı başlatabilirsin.'
          : 'Pick a chat from the sidebar or use private search to start a new connection.',
      hint:
        language === 'tr'
          ? 'Bir sohbet seç veya yeni bir konuşma başlat.'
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
  const myAppThemeClass = getNacomPassAppThemeClass(
    myNacomPassMembership,
    myNacomPassPreferences
  )
  const myAppGlowClass = getNacomPassAppGlowClass(
    myNacomPassMembership,
    myNacomPassPreferences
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

  const sidebarItems = useMemo<SidebarItem[]>(
    () =>
      otherProfiles.map((profile) => {
        const conversation = directConversationByProfile.get(profile.id) ?? null
        const lastMessage = conversation
          ? (messagesByConversation.get(conversation.id) ?? []).slice(-1)[0] ?? null
          : null

        return { profile, conversation, lastMessage }
      }),
    [directConversationByProfile, messagesByConversation, otherProfiles]
  )

  const findRequestForProfile = useCallback(
    (profileId: string) =>
      chatRequests.find(
        (request) =>
          (request.requester_id === currentProfileId && request.target_id === profileId) ||
          (request.target_id === currentProfileId && request.requester_id === profileId)
      ) ?? null,
    [chatRequests, currentProfileId]
  )

  const getPrivateSearchStateMessage = useCallback(
    ({
      request,
      conversation,
    }: {
      request: ChatRequest | null
      conversation: Conversation | null
    }) => {
      if (conversation) {
        return text.chat.existingConversation
      }

      if (request?.target_id === currentProfileId) {
        return text.chat.requestIncomingHint
      }

      if (request) {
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

          if (!profile || directConversationByProfile.has(profile.id)) {
            return null
          }

          return {
            request,
            profile,
            direction: request.target_id === currentProfileId ? 'incoming' : 'outgoing',
          } satisfies ChatRequestListItem
        })
        .filter((item): item is ChatRequestListItem => item !== null),
    [chatRequests, currentProfileId, directConversationByProfile, profileMap]
  )

  const resolvedPrivateSearchResult = useMemo<PrivateProfileSearchResult | null>(() => {
    if (!privateSearchResult) return null

    const conversation =
      directConversationByProfile.get(privateSearchResult.profile.id) ??
      privateSearchResult.conversation ??
      null
    const request = findRequestForProfile(privateSearchResult.profile.id) ?? null

    return {
      profile: privateSearchResult.profile,
      request,
      conversation,
    }
  }, [directConversationByProfile, findRequestForProfile, privateSearchResult])

  const privateSearchItem = useMemo<SidebarItem | null>(() => {
    if (!resolvedPrivateSearchResult) return null

    const conversation =
      resolvedPrivateSearchResult.conversation ??
      directConversationByProfile.get(resolvedPrivateSearchResult.profile.id) ??
      null

    const lastMessage = conversation
      ? (messagesByConversation.get(conversation.id) ?? []).slice(-1)[0] ?? null
      : null

    return {
      profile: resolvedPrivateSearchResult.profile,
      conversation,
      lastMessage,
    }
  }, [directConversationByProfile, messagesByConversation, resolvedPrivateSearchResult])

  const conversationItems = useMemo(
    () =>
      sidebarItems
        .filter((item) => item.conversation)
        .sort((left, right) => {
          const leftTime =
            left.lastMessage?.created_at ??
            left.conversation?.last_message_at ??
            left.profile.last_seen_at ??
            ''
          const rightTime =
            right.lastMessage?.created_at ??
            right.conversation?.last_message_at ??
            right.profile.last_seen_at ??
            ''

          if (leftTime && rightTime && leftTime !== rightTime) {
            return new Date(rightTime).getTime() - new Date(leftTime).getTime()
          }

          return getProfileName(left.profile).localeCompare(getProfileName(right.profile), language)
        }),
    [language, sidebarItems]
  )

  const searchQuery = deferredSearchValue.trim().toLowerCase()
  const hasActiveSearch = searchQuery.length > 0

  const matchesSearch = useCallback(
    (item: SidebarItem) => {
      if (!searchQuery) return true

      const name = getProfileName(item.profile).toLowerCase()
      const username = item.profile.username.toLowerCase()
      const bio = item.profile.bio?.toLowerCase() ?? ''

      return name.includes(searchQuery) || username.includes(searchQuery) || bio.includes(searchQuery)
    },
    [searchQuery]
  )

  const filteredConversationItems = useMemo(
    () => conversationItems.filter(matchesSearch),
    [conversationItems, matchesSearch]
  )

  const visibleItems = useMemo(
    () => [
      ...filteredConversationItems,
      ...(privateSearchItem ? [privateSearchItem] : []),
    ],
    [filteredConversationItems, privateSearchItem]
  )

  const selectableProfileIds = useMemo(() => {
    const ids = new Set(visibleItems.map((item) => item.profile.id))

    for (const item of pendingRequestItems) {
      ids.add(item.profile.id)
    }

    return ids
  }, [pendingRequestItems, visibleItems])

  const selectedProfile = useMemo(() => {
    if (selectedProfileId && (!hasActiveSearch || selectableProfileIds.has(selectedProfileId))) {
      return profileMap.get(selectedProfileId) ?? null
    }

    return (
      filteredConversationItems[0]?.profile ??
      privateSearchItem?.profile ??
      conversationItems[0]?.profile ??
      null
    )
  }, [
    conversationItems,
    filteredConversationItems,
    hasActiveSearch,
    privateSearchItem,
    profileMap,
    selectedProfileId,
    selectableProfileIds,
  ])

  const selectedConversation = useMemo(() => {
    if (!selectedProfile) return null
    return directConversationByProfile.get(selectedProfile.id) ?? null
  }, [directConversationByProfile, selectedProfile])

  const selectedRequest = useMemo(
    () => (selectedProfile ? findRequestForProfile(selectedProfile.id) : null),
    [findRequestForProfile, selectedProfile]
  )

  const selectedMessages = useMemo(() => {
    if (!selectedConversation?.id) return []
    return messagesByConversation.get(selectedConversation.id) ?? []
  }, [messagesByConversation, selectedConversation?.id])
  const selectedConversationParticipants = useMemo(() => {
    if (!selectedConversation?.id) return []

    return participants.filter(
      (participant) =>
        participant.conversation_id === selectedConversation.id && participant.left_at === null
    )
  }, [participants, selectedConversation?.id])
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
    const isDirectConversation = selectedConversation?.kind === 'direct'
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
    selectedConversation?.kind,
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

    const [{ data: participantRows, error: participantsError }, { data: requestRows, error: requestsError }] =
      await Promise.all([
        supabase
          .from('conversation_participants')
          .select(
            'conversation_id, user_id, role, joined_at, last_read_at, archived_at, left_at'
          )
          .is('left_at', null),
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
      safeParticipants = (participantRows as ConversationParticipant[] | null) ?? []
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
            'user_id, tier, status, source, source_code_id, activated_at, activated_by, revoked_at, revoked_by, revoke_reason'
          )
          .in('user_id', visibleProfileIds),
        supabase
          .from('nacom_pass_preferences')
          .select('user_id, font_style, profile_background_style, app_surface_effect')
          .in('user_id', visibleProfileIds),
      ])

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
      const matchingRequest = findRequestForProfile(profileRow.id)
      const [
        avatarUrl,
        { data: membershipRow },
        { data: preferenceRow },
      ] = await Promise.all([
        createAvatarUrl(profileRow.avatar_path),
        supabase
          .from('nacom_pass_memberships')
          .select(
            'user_id, tier, status, source, source_code_id, activated_at, activated_by, revoked_at, revoked_by, revoke_reason'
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
          request: matchingRequest,
          conversation: existingConversation,
        })
      )
      setSelectedProfileId(profileRow.id)
      setComposerValue('')
      setChatNotice(null)
    } catch (searchError) {
      setPrivateSearchResult(null)
      setPrivateSearchMessage(getErrorMessage(searchError, text.errors.generic))
    } finally {
      setIsPrivateSearchLoading(false)
    }
  }, [
    directConversationByProfile,
    findRequestForProfile,
    getErrorMessage,
    getPrivateSearchStateMessage,
    privateSearchValue,
    text.chat.privateSearchInvalid,
    text.chat.privateSearchNoResult,
    text.errors.generic,
  ])

  const handleCreateChatRequest = useCallback(
    async (profileId: string) => {
      if (!user || !currentProfileId || profileId === currentProfileId) return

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

      const { data, error } = await supabase.rpc('create_direct_conversation', {
        other_user_id: profile.id,
      })

      if (error) {
        setChatNotice({
          message: getErrorMessage(error, text.errors.generic),
          tone: 'error',
        })
        setPendingConversationProfileId(null)
        return null
      }

      const nextConversationId = typeof data === 'string' ? data : null

      if (!nextConversationId) {
        setChatNotice({
          message: text.chat.conversationNotCreated,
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

  const handleDeleteConversation = useCallback(async () => {
    if (
      !user ||
      !currentProfileId ||
      !selectedConversation?.id ||
      !selectedProfile?.id ||
      isDeletingConversation
    ) {
      return
    }

    const confirmed = window.confirm(deleteConversationConfirmMessage)

    if (!confirmed) {
      return
    }

    const conversationId = selectedConversation.id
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
    setComposerValue('')
    setMobileView('inbox')
    previousConversationIdRef.current = null
    previousMessageCountRef.current = 0

    try {
      const { error } = await supabase
        .from('conversation_participants')
        .update({ archived_at: archivedAt })
        .eq('conversation_id', conversationId)
        .eq('user_id', currentProfileId)
        .is('left_at', null)

      if (error) {
        throw error
      }

      showToast(deleteConversationSuccessMessage, 'success')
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
    deleteConversationConfirmMessage,
    deleteConversationSuccessMessage,
    getErrorMessage,
    isDeletingConversation,
    loadMessagingData,
    resolvedPrivateSearchResult?.conversation?.id,
    selectedConversation?.id,
    selectedProfile?.id,
    showToast,
    text.errors.generic,
    user,
  ])

  const handleSendMessage = useCallback(async () => {
    const trimmedText = composerValue.trim()

    if (!trimmedText || !user || !currentProfileId || isSending || !selectedProfile) {
      return
    }

    setIsSending(true)
    setChatNotice(null)

    let conversationId = selectedConversation?.id ?? null

    if (!conversationId) {
      conversationId = await ensureDirectConversation(selectedProfile)

      if (!conversationId) {
        setIsSending(false)
        return
      }
    }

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

    if (error) {
      markMessageDeliveryState(optimisticMessage.id, 'failed')
      setChatNotice({
        message: getErrorMessage(error, text.errors.generic),
        tone: 'error',
      })
      setIsSending(false)
      return
    }

    const insertedMessage = parseConversationMessage(insertedMessageRow)

    if (insertedMessage) {
      mergeIncomingMessage(insertedMessage, optimisticMessage.id)
    }

    setIsSending(false)
  }, [
    addOptimisticMessage,
    composerValue,
    currentProfileId,
    ensureDirectConversation,
    getErrorMessage,
    isSending,
    markMessageDeliveryState,
    mergeIncomingMessage,
    selectedConversation?.id,
    selectedProfile,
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
    if (!selectedProfile && mobileView === 'thread') {
      setMobileView('inbox')
    }
  }, [mobileView, selectedProfile])

  useEffect(() => {
    if (
      selectedProfileId &&
      profileMap.has(selectedProfileId) &&
      (!hasActiveSearch || selectableProfileIds.has(selectedProfileId))
    ) {
      return
    }

    const nextProfileId =
      filteredConversationItems[0]?.profile.id ??
      privateSearchItem?.profile.id ??
      conversationItems[0]?.profile.id ??
      null

    setSelectedProfileId(nextProfileId)
  }, [
    conversationItems,
    filteredConversationItems,
    hasActiveSearch,
    privateSearchItem,
    profileMap,
    selectedProfileId,
    selectableProfileIds,
  ])

  useEffect(() => {
    if (
      selectedConversation &&
      pendingConversationProfileId &&
      pendingConversationProfileId === selectedProfile?.id
    ) {
      setPendingConversationProfileId(null)
    }
  }, [pendingConversationProfileId, selectedConversation, selectedProfile?.id])

  useEffect(() => {
    if (
      !selectedConversation?.id ||
      selectedConversation.kind !== 'direct' ||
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
      pendingReadReceiptRef.current[selectedConversation.id] === lastMessage.created_at
    ) {
      return
    }

    pendingReadReceiptRef.current[selectedConversation.id] = lastMessage.created_at

    setParticipants((currentParticipants) =>
      currentParticipants.map((participant) => {
        if (
          participant.conversation_id !== selectedConversation.id ||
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
      .eq('conversation_id', selectedConversation.id)
      .eq('user_id', currentProfileId)
      .is('left_at', null)
      .then(({ error }) => {
        if (error) {
          console.warn('Conversation read marker could not be updated:', error)
          delete pendingReadReceiptRef.current[selectedConversation.id]
        }
      })
  }, [
    currentProfileId,
    lastMessage,
    mobileView,
    mySelectedConversationParticipant,
    selectedConversation,
  ])

  useEffect(() => {
    const container = threadScrollRef.current
    const conversationId = selectedConversation?.id ?? null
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
    selectedConversation?.id,
    selectedMessages,
  ])

  return (
    <main className="h-[100dvh] min-h-[100dvh] overflow-hidden px-1.5 py-1.5 sm:px-2 sm:py-2 lg:px-2.5 lg:py-2.5 xl:px-3 xl:py-3">
      <ToastStack items={toasts} />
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
                existingConversation: text.chat.existingConversation,
                selfProfile: text.chat.selfProfile,
                settingsButton: text.chat.settingsButton,
                nacomPassButton: text.nacomPass.title,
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
              currentProfile={myProfile}
              currentAvatarUrl={myProfile ? avatarUrls[myProfile.id] : null}
              currentMembership={myNacomPassMembership}
              currentPreferences={myNacomPassPreferences}
              requestItems={pendingRequestItems}
              conversationItems={filteredConversationItems}
              selectedProfileId={selectedProfile?.id ?? null}
              searchValue={searchValue}
              onSearchChange={setSearchValue}
              onSelectProfile={(profileId) => {
                setSelectedProfileId(profileId)
                setComposerValue('')
                setChatNotice(null)
                setMobileView('thread')
              }}
              onSendChatRequest={(profileId) => void handleCreateChatRequest(profileId)}
              onAcceptRequest={(requestId) => void handleRespondToRequest(requestId, 'accepted')}
              onRejectRequest={(requestId) => void handleRespondToRequest(requestId, 'rejected')}
              onCancelRequest={(requestId) => void handleCancelChatRequest(requestId)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenNacomPass={() => setIsNacomPassOpen(true)}
              avatarUrls={avatarUrls}
              membershipsByUserId={membershipsByUserId}
              summary={{
                requests: pendingRequestItems.length,
                conversations: filteredConversationItems.length,
              }}
              privateSearchValue={privateSearchValue}
              onPrivateSearchChange={setPrivateSearchValue}
              onPrivateSearchSubmit={() => void handlePrivateSearch()}
              privateSearchLoading={isPrivateSearchLoading}
              privateSearchMessage={privateSearchMessage}
              privateSearchResult={resolvedPrivateSearchResult}
              requestActionKey={requestActionKey}
            />
          </div>

          <section
            className={`app-main-shell relative h-full min-h-0 flex-col overflow-hidden ${isMobileThreadView ? 'flex' : 'hidden'} xl:flex ${myAppThemeClass} ${myAppGlowClass}`.trim()}
          >
            <ChatHeader
              profile={selectedProfile}
              avatarUrl={selectedProfile ? avatarUrls[selectedProfile.id] : null}
              language={language}
              membership={selectedProfile ? nacomPassMembershipMap.get(selectedProfile.id) ?? null : null}
              preferences={selectedProfile ? nacomPassPreferencesMap.get(selectedProfile.id) ?? null : null}
              appThemeClass={myAppThemeClass}
              appGlowClass={myAppGlowClass}
              hasConversation={Boolean(selectedConversation)}
              labels={{
                conversationWith: text.chat.conversationWith,
                unknownPresence: text.chat.unknownPresence,
                startConversation: text.chat.startConversation,
                conversationReady: text.chat.conversationReady,
                conversationNotCreated: text.chat.conversationNotCreated,
                conversationActions: conversationActionsLabel,
                deleteConversation: deleteConversationLabel,
                deletingConversation: deletingConversationLabel,
                lastActivity: text.chat.lastActivity,
                noBio: text.chat.noBio,
                backToInbox: text.chat.backToInbox,
              }}
              lastMessageAt={lastMessage?.created_at ?? null}
              allowConversationStart={false}
              onStartConversation={() => {}}
              onDeleteConversation={() => void handleDeleteConversation()}
              isDeletingConversation={isDeletingConversation}
              isCreatingConversation={pendingConversationProfileId === selectedProfile?.id}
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
                        selectedProfile && !selectedConversation
                          ? text.chat.requestRequiredComposer
                          : text.chat.noConversationReady,
                      loading: text.common.loading,
                      today: text.chat.today,
                    }}
                    emptyState={emptyChatState}
                    isLoading={isLoading}
                    isOpeningConversation={pendingConversationProfileId === selectedProfile?.id && !selectedConversation}
                    hasSelectedProfile={Boolean(selectedProfile)}
                    hasConversation={Boolean(selectedConversation)}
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
                      : selectedConversation
                        ? text.chat.composerPlaceholder
                        : text.chat.requestRequiredComposer
                  }
                  hint={
                    selectedConversation
                      ? text.chat.messageInputHint
                      : selectedRequest?.target_id === currentProfileId
                        ? text.chat.requestIncomingHint
                        : text.chat.requestRequiredComposer
                  }
                  disabled={
                    !selectedProfile ||
                    !selectedConversation ||
                    (pendingConversationProfileId === selectedProfile?.id && !selectedConversation)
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
          </section>
        </div>
      </div>

      <SettingsPanel
        isOpen={isSettingsOpen}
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
        passSaving={isSavingNacomPassPreferences}
        onClose={() => setIsSettingsOpen(false)}
        onOpenNacomPass={() => setIsNacomPassOpen(true)}
        onSaveProfile={handleSaveProfile}
        onSavePassPreferences={handleSaveNacomPassPreferences}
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
        labels={{
          title: text.nacomPass.title,
          subtitle: text.nacomPass.subtitle,
          currentStatus: text.nacomPass.currentStatus,
          inactiveStatus: text.nacomPass.inactiveStatus,
          codeLabel: text.nacomPass.codeLabel,
          codePlaceholder: text.nacomPass.codePlaceholder,
          redeem: text.nacomPass.redeem,
          redeeming: text.nacomPass.redeeming,
          close: text.common.close,
          tiersTitle: text.nacomPass.tiersTitle,
          tierHighlights: text.nacomPass.tierHighlights,
        }}
        onClose={() => setIsNacomPassOpen(false)}
        onRedeemCode={handleRedeemNacomPassCode}
      />
    </main>
  )
}
