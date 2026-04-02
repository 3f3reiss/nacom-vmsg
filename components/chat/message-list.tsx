import { AnimatePresence, motion } from 'framer-motion'
import {
  ConversationMessage,
  NacomPassMembership,
  Profile,
} from '../../lib/app-types'
import {
  formatConversationDay,
  formatTime,
  getProfileName,
} from '../../lib/profile-utils'
import { BrandMark } from '../ui/brand-mark'
import { NacomPassIdentity } from '../ui/nacom-pass-identity'

type MessageListProps = {
  language: 'tr' | 'en'
  messages: ConversationMessage[]
  currentUserId: string | null
  profiles: Map<string, Profile>
  membershipsByUserId: Record<string, NacomPassMembership | null>
  labels: {
    you: string
    sent: string
    sending: string
    sendFailed: string
    unknownUser: string
    noMessages: string
    selectContact: string
    noConversationReady: string
    loading: string
    today: string
  }
  isLoading: boolean
  isOpeningConversation: boolean
  hasSelectedProfile: boolean
  hasConversation: boolean
}

type DayEntry = {
  type: 'day'
  key: string
  label: string
}

type ClusterEntry = {
  type: 'cluster'
  key: string
  isOwn: boolean
  senderId: string | null
  senderName: string
  timestamp: string
  messages: ConversationMessage[]
}

const CLUSTER_WINDOW_MS = 5 * 60 * 1000

export function MessageList({
  language,
  messages,
  currentUserId,
  profiles,
  membershipsByUserId,
  labels,
  isLoading,
  isOpeningConversation,
  hasSelectedProfile,
  hasConversation,
}: MessageListProps) {
  function renderState(label: string) {
    return (
      <div className="flex h-full items-center justify-center px-4 py-8">
        <div className="thread-empty-state max-w-md rounded-[28px] px-6 py-7 text-center">
          <div className="thread-empty-badge">
            <BrandMark
              label="NACOM"
              caption={language === 'tr' ? 'Mesaj Alani' : 'Message space'}
              compact
            />
          </div>
          <p className="thread-empty-copy mt-5 text-sm leading-7 text-[color:var(--text-secondary)]">
            {label}
          </p>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return renderState(labels.loading)
  }

  if (!hasSelectedProfile) {
    return renderState(labels.selectContact)
  }

  if (isOpeningConversation) {
    return renderState(labels.loading)
  }

  if (!hasConversation) {
    return renderState(labels.noConversationReady)
  }

  if (messages.length === 0) {
    return renderState(labels.noMessages)
  }

  const entries: Array<DayEntry | ClusterEntry> = []
  let currentDayLabel: string | null = null
  let activeCluster: ClusterEntry | null = null

  for (const message of messages) {
    const dayLabel = formatConversationDay(message.created_at, language, labels.today)
    const isOwn = message.sender_id === currentUserId
    const senderProfile = message.sender_id ? profiles.get(message.sender_id) ?? null : null
    const senderName = isOwn
      ? labels.you
      : senderProfile
        ? getProfileName(senderProfile)
        : labels.unknownUser

    if (dayLabel !== currentDayLabel) {
      currentDayLabel = dayLabel
      activeCluster = null
      entries.push({
        type: 'day',
        key: `day-${message.id}`,
        label: dayLabel,
      })
    }

    const previousMessage = activeCluster?.messages[activeCluster.messages.length - 1] ?? null
    const canJoinCluster =
      Boolean(activeCluster) &&
      activeCluster?.senderId === message.sender_id &&
      previousMessage !== null &&
      new Date(message.created_at).getTime() - new Date(previousMessage.created_at).getTime() <=
        CLUSTER_WINDOW_MS

    if (canJoinCluster && activeCluster) {
      activeCluster.messages.push(message)
      activeCluster.timestamp = message.created_at
      continue
    }

    activeCluster = {
      type: 'cluster',
      key: `cluster-${message.id}`,
      isOwn,
      senderId: message.sender_id,
      senderName,
      timestamp: message.created_at,
      messages: [message],
    }

    entries.push(activeCluster)
  }

  return (
    <div className="space-y-5 pb-1 sm:space-y-6">
      <AnimatePresence initial={false}>
        {entries.map((entry, entryIndex) => {
          if (entry.type === 'day') {
            return (
              <div key={entry.key} className="flex justify-center py-2">
                <div className="message-day-chip rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">
                  {entry.label}
                </div>
              </div>
            )
          }

          const latestClusterMessage = entry.messages[entry.messages.length - 1] ?? null
          const deliveryState = latestClusterMessage?.delivery_state ?? null

          return (
            <motion.div
              key={entry.key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: Math.min(entryIndex * 0.01, 0.08) }}
              className={`flex ${entry.isOwn ? 'justify-end' : 'justify-start'}`}
            >
              <article className="message-cluster-shell max-w-[88%] sm:max-w-[76%]">
                <div
                  className={`message-cluster-meta mb-2.5 flex items-center gap-2 ${
                    entry.isOwn ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <NacomPassIdentity
                    name={entry.senderName}
                    membership={
                      entry.senderId ? membershipsByUserId[entry.senderId] ?? null : null
                    }
                    language={language}
                    size="sm"
                  />
                  <span className="message-cluster-time text-[11px] text-[color:var(--text-muted)]">
                    {formatTime(entry.timestamp, language)}
                  </span>
                  {entry.isOwn && deliveryState ? (
                    <span
                      className={`message-delivery-chip rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                        deliveryState === 'failed'
                          ? 'message-delivery-chip-failed border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] text-[color:var(--danger)]'
                          : 'message-delivery-chip-pending border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] text-[color:var(--text-muted)]'
                      }`}
                    >
                      {deliveryState === 'failed' ? labels.sendFailed : labels.sending}
                    </span>
                  ) : null}
                </div>

                <div
                  className={`flex flex-col gap-1.5 ${
                    entry.isOwn ? 'items-end' : 'items-start'
                  }`}
                >
                  {entry.messages.map((message, messageIndex) => (
                    <div
                      key={message.id}
                      className={`message-bubble max-w-full border px-4 py-3 text-[15px] leading-7 ${
                        entry.isOwn
                          ? message.delivery_state === 'failed'
                            ? 'message-bubble-own message-bubble-failed border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)]/50 text-[color:var(--text-primary)]'
                            : message.delivery_state === 'pending'
                              ? 'message-bubble-own message-bubble-pending border-transparent bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent)_88%,white),var(--accent-strong))] text-[color:var(--accent-contrast)] opacity-80'
                              : 'message-bubble-own border-transparent bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)]'
                          : 'message-bubble-incoming border-[color:var(--border-soft)] bg-[color:var(--surface-elevated)] text-[color:var(--text-primary)]'
                      } ${getBubbleRadiusClass(entry.isOwn, messageIndex, entry.messages.length)}`}
                    >
                      <p className="message-bubble-content whitespace-pre-wrap break-words">
                        {message.content}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

function getBubbleRadiusClass(isOwn: boolean, index: number, total: number) {
  if (total === 1) {
    return isOwn ? 'rounded-[22px] rounded-br-[10px]' : 'rounded-[22px] rounded-bl-[10px]'
  }

  if (isOwn) {
    if (index === 0) {
      return 'rounded-[22px] rounded-br-[10px]'
    }

    if (index === total - 1) {
      return 'rounded-[22px] rounded-tr-[10px]'
    }

    return 'rounded-[22px] rounded-r-[10px]'
  }

  if (index === 0) {
    return 'rounded-[22px] rounded-bl-[10px]'
  }

  if (index === total - 1) {
    return 'rounded-[22px] rounded-tl-[10px]'
  }

  return 'rounded-[22px] rounded-l-[10px]'
}
