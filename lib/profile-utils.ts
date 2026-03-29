import { User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { Language, Profile } from './app-types'

const USERNAME_MIN_LENGTH = 3
const USERNAME_MAX_LENGTH = 24
const USERNAME_PATTERN = /^[a-z0-9_]+$/
const LOCALE_BY_LANGUAGE: Record<Language, string> = {
  tr: 'tr-TR',
  en: 'en-US',
}

function isSameDay(left: Date, right: Date) {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

function transliterateTurkish(value: string) {
  return value.replace(/[çğıöşüÇĞİÖŞÜIı]/g, (character) => {
    switch (character) {
      case 'ç':
      case 'Ç':
        return 'c'
      case 'ğ':
      case 'Ğ':
        return 'g'
      case 'ı':
      case 'İ':
      case 'I':
        return 'i'
      case 'ö':
      case 'Ö':
        return 'o'
      case 'ş':
      case 'Ş':
        return 's'
      case 'ü':
      case 'Ü':
        return 'u'
      default:
        return character
    }
  })
}

export function buildDefaultUsername(userId: string) {
  return `user_${userId.replace(/-/g, '').slice(0, 8)}`
}

export function buildDisplayName(user: User) {
  const metadataName =
    typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : ''
  const emailLabel = user.email?.split('@')[0]?.trim() ?? ''

  return metadataName || emailLabel || buildDefaultUsername(user.id)
}

export function getProfileName(profile: Profile | null | undefined) {
  if (!profile) return 'Unknown'
  return profile.display_name?.trim() || profile.username
}

export function sanitizeUsernameInput(value: string, fallback: string) {
  const normalized = transliterateTurkish(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, USERNAME_MAX_LENGTH)

  return normalized.length >= USERNAME_MIN_LENGTH ? normalized : fallback
}

export function isValidUsername(value: string | null | undefined) {
  if (!value) return false

  return (
    value.length >= USERNAME_MIN_LENGTH &&
    value.length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(value)
  )
}

async function usernameExists(username: string, userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username.toLowerCase())
    .neq('id', userId)
    .limit(1)
    .maybeSingle()

  if (error) {
    throw error
  }

  return Boolean(data)
}

export async function resolveAvailableUsername(
  input: string,
  userId: string,
  currentUsername?: string | null
) {
  const fallback = buildDefaultUsername(userId)
  const requested = sanitizeUsernameInput(input, fallback)
  const safeCurrent = currentUsername ? sanitizeUsernameInput(currentUsername, fallback) : null

  if (safeCurrent && requested === safeCurrent) {
    return {
      username: requested,
      adjusted: requested !== input.trim(),
    }
  }

  if (!(await usernameExists(requested, userId))) {
    return {
      username: requested,
      adjusted: requested !== input.trim(),
    }
  }

  const suffix = userId.replace(/-/g, '').slice(0, 4)
  const suffixedBase = requested.slice(0, USERNAME_MAX_LENGTH - suffix.length - 1)
  const suffixed = `${suffixedBase}_${suffix}`

  if (!(await usernameExists(suffixed, userId))) {
    return {
      username: suffixed,
      adjusted: true,
    }
  }

  return {
    username: fallback,
    adjusted: true,
  }
}

export function getInitials(value: string) {
  const cleaned = value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  return cleaned || 'NV'
}

export async function ensureProfileRow(currentUser: User) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, bio, avatar_path, language, theme, last_seen_at')
    .eq('id', currentUser.id)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (data) {
    const fallbackUsername = buildDefaultUsername(currentUser.id)
    const safeUsername = isValidUsername(data.username)
      ? data.username.toLowerCase()
      : fallbackUsername
    const safeLanguage = data.language === 'en' ? 'en' : 'tr'
    const safeTheme =
      data.theme === 'light' || data.theme === 'dark' || data.theme === 'system'
        ? data.theme
        : 'dark'

    if (
      safeUsername !== data.username ||
      safeLanguage !== data.language ||
      safeTheme !== data.theme
    ) {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          username: safeUsername,
          language: safeLanguage,
          theme: safeTheme,
        })
        .eq('id', currentUser.id)

      if (updateError) {
        throw updateError
      }

      return {
        ...data,
        username: safeUsername,
        language: safeLanguage,
        theme: safeTheme,
      } as Profile
    }

    return data as Profile
  }

  const defaultProfile = {
    id: currentUser.id,
    username: buildDefaultUsername(currentUser.id),
    display_name: buildDisplayName(currentUser),
    language: 'tr' as Language,
    theme: 'dark' as const,
  }

  const { error: insertError } = await supabase.from('profiles').insert(defaultProfile)

  if (insertError) {
    if (insertError.code === '23505') {
      const { data: existing, error: refetchError } = await supabase
        .from('profiles')
        .select('id, username, display_name, bio, avatar_path, language, theme, last_seen_at')
        .eq('id', currentUser.id)
        .maybeSingle()

      if (refetchError) {
        throw refetchError
      }

      if (existing) {
        return existing as Profile
      }
    }

    throw insertError
  }

  return {
    ...defaultProfile,
    bio: null,
    avatar_path: null,
    last_seen_at: null,
  } satisfies Profile
}

export async function createAvatarUrl(avatarPath: string | null | undefined) {
  if (!avatarPath) return null

  const { data, error } = await supabase.storage
    .from('avatars')
    .createSignedUrl(avatarPath, 60 * 60)

  if (error) {
    return null
  }

  return data.signedUrl
}

export function formatTime(value: string, language: Language) {
  return new Intl.DateTimeFormat(LOCALE_BY_LANGUAGE[language], {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function formatDateLabel(value: string, language: Language) {
  return new Intl.DateTimeFormat(LOCALE_BY_LANGUAGE[language], {
    day: '2-digit',
    month: 'short',
  }).format(new Date(value))
}

export function formatConversationDay(
  value: string,
  language: Language,
  todayLabel: string
) {
  const date = new Date(value)
  const now = new Date()

  if (isSameDay(date, now)) {
    return todayLabel
  }

  return new Intl.DateTimeFormat(LOCALE_BY_LANGUAGE[language], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

export function formatPresence(value: string | null, language: Language) {
  if (!value) {
    return language === 'tr' ? 'Durum bilgisi yok' : 'No presence data'
  }

  const date = new Date(value)
  const minutes = Math.max(1, Math.floor((Date.now() - date.getTime()) / 60000))

  if (minutes < 2) {
    return language === 'tr' ? 'Şimdi aktif' : 'Active now'
  }

  if (minutes < 15) {
    return language === 'tr' ? 'Az önce aktifti' : 'Active recently'
  }

  if (minutes < 60) {
    return language === 'tr'
      ? `${minutes} dk önce aktifti`
      : `Seen ${minutes} min ago`
  }

  const locale = LOCALE_BY_LANGUAGE[language]

  if (isSameDay(date, new Date())) {
    return language === 'tr'
      ? `Bugün ${formatTime(value, language)} görüldü`
      : `Seen today at ${formatTime(value, language)}`
  }

  return language === 'tr'
    ? `${new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'long',
      }).format(date)} görüldü`
    : `Seen on ${new Intl.DateTimeFormat(locale, {
        month: 'long',
        day: 'numeric',
      }).format(date)}`
}
