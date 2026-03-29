import { Language } from './app-types'

type ErrorLike = {
  message?: unknown
  details?: unknown
  hint?: unknown
  code?: unknown
  error_description?: unknown
}

function extractString(value: unknown): string | null {
  if (typeof value !== 'string') return null

  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function joinParts(parts: Array<string | null | undefined>) {
  return parts.filter((part): part is string => Boolean(part)).join(' ')
}

function translate(language: Language, tr: string, en: string) {
  return language === 'tr' ? tr : en
}

function mapKnownMessage(message: string, language: Language) {
  const lower = message.toLowerCase()

  if (lower.includes('duplicate key value') || lower.includes('already exists')) {
    return translate(language, 'Bu kayıt zaten mevcut.', 'This record already exists.')
  }

  if (lower.includes('invalid login credentials')) {
    return translate(language, 'E-posta veya şifre hatalı.', 'The email or password is incorrect.')
  }

  if (lower.includes('email not confirmed') || lower.includes('email not verified')) {
    return translate(
      language,
      'E-posta doğrulaması tamamlanmadı. Gelen kutunuzu kontrol edin.',
      'Email verification is not complete yet. Please check your inbox.'
    )
  }

  if (lower.includes('user already registered')) {
    return translate(
      language,
      'Bu e-posta adresiyle kayıtlı bir hesap zaten var.',
      'An account is already registered with this email address.'
    )
  }

  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return translate(
      language,
      'Bu işlem için gerekli Supabase izni bulunamadı.',
      'This action is blocked by Supabase permissions.'
    )
  }

  if (lower.includes('foreign key')) {
    return translate(
      language,
      'İlişkili profil veya konuşma kaydı bulunamadı. Sayfayı yenileyip tekrar deneyin.',
      'A related profile or conversation record could not be found. Refresh and try again.'
    )
  }

  if (lower.includes('jwt') && lower.includes('expired')) {
    return translate(
      language,
      'Oturum süresi doldu. Lütfen yeniden giriş yapın.',
      'Your session expired. Please sign in again.'
    )
  }

  if (lower.includes('bucket') && lower.includes('not found')) {
    return translate(language, 'Avatar alanı bulunamadı.', 'The avatar bucket could not be found.')
  }

  if (lower.includes('mime type') || lower.includes('invalid file')) {
    return translate(language, 'Geçersiz dosya türü.', 'Invalid file type.')
  }

  if (lower.includes('network request failed') || lower.includes('failed to fetch')) {
    return translate(
      language,
      'Ağ bağlantısı kurulamadı. İnternet erişiminizi ve Supabase bağlantınızı kontrol edin.',
      'The network request failed. Check your internet access and Supabase connectivity.'
    )
  }

  if (lower.includes('sms') && lower.includes('not enabled')) {
    return translate(
      language,
      'Telefon doğrulaması etkin değil. Supabase Auth ayarlarında telefon sağlayıcısını yapılandırın.',
      'Phone verification is not enabled. Configure a phone provider in Supabase Auth.'
    )
  }

  if (lower.includes('phone') && lower.includes('not configured')) {
    return translate(
      language,
      'Telefon doğrulaması yapılandırılmamış. Supabase Auth ayarlarını kontrol edin.',
      'Phone verification is not configured. Check your Supabase Auth settings.'
    )
  }

  if (lower.includes('smtp') && lower.includes('not configured')) {
    return translate(
      language,
      'E-posta gönderimi yapılandırılmamış. Supabase SMTP ayarlarını kontrol edin.',
      'Email delivery is not configured. Check your Supabase SMTP settings.'
    )
  }

  if (lower.includes('invalid phone number') || lower.includes('phone number')) {
    return translate(
      language,
      'Telefon numarası geçersiz görünüyor. Uluslararası formatla tekrar deneyin.',
      'The phone number looks invalid. Try again with an international format.'
    )
  }

  if (lower.includes('invalid email')) {
    return translate(
      language,
      'E-posta adresi geçersiz görünüyor. Lütfen biçimi kontrol edin.',
      'The email address looks invalid. Please check the format.'
    )
  }

  if (lower.includes('chat request') && lower.includes('accepted')) {
    return translate(
      language,
      'Yeni bir özel konuşma açmadan önce sohbet isteğinin kabul edilmesi gerekir.',
      'A chat request must be accepted before a new direct conversation can start.'
    )
  }

  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return translate(
      language,
      'Çok sık deneme yapıldı. Biraz bekleyip tekrar deneyin.',
      'Too many attempts were made. Please wait a moment and try again.'
    )
  }

  return message
}

export function normalizeErrorMessage(
  error: unknown,
  language: Language,
  fallback: string
): string {
  if (!error) {
    return fallback
  }

  if (typeof error === 'string') {
    return mapKnownMessage(error, language)
  }

  if (error instanceof Error) {
    return mapKnownMessage(error.message || fallback, language)
  }

  if (Array.isArray(error)) {
    const message = error
      .map((entry) => normalizeErrorMessage(entry, language, ''))
      .filter(Boolean)
      .join(' ')

    return message || fallback
  }

  if (typeof error === 'object') {
    const value = error as ErrorLike
    const message = extractString(value.message)
    const description = extractString(value.error_description)
    const details = extractString(value.details)
    const hint = extractString(value.hint)
    const code = extractString(value.code)

    const combined = joinParts([
      message ?? description,
      details && details !== message ? details : null,
      hint ? `(${hint})` : null,
      !message && !description && code ? `[${code}]` : null,
    ])

    if (combined) {
      return mapKnownMessage(combined, language)
    }

    try {
      const serialized = JSON.stringify(error)

      if (serialized && serialized !== '{}' && serialized !== '[]') {
        return serialized
      }
    } catch {
      return fallback
    }
  }

  return fallback
}
