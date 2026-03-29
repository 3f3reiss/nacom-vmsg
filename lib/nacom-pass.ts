import {
  Language,
  NacomPassMembership,
  NacomPassPreferences,
  NacomPassTier,
} from './app-types'

export const NACOM_PASS_FONT_OPTIONS = [
  'default',
  'modern',
  'editorial',
  'mono',
] as const

export const NACOM_PASS_BACKGROUND_OPTIONS = [
  'default',
  'azure',
  'emerald',
  'rose',
  'sunset',
  'midnight',
  'rainbow',
] as const

export const NACOM_PASS_EFFECT_OPTIONS = ['default', 'ultimate'] as const

export function getNacomPassTierRank(tier: NacomPassTier | null | undefined) {
  switch (tier) {
    case 'plus':
      return 1
    case 'premium':
      return 2
    case 'ultimate':
      return 3
    default:
      return 0
  }
}

export function getActiveNacomPassMembership(
  membership: NacomPassMembership | null | undefined
) {
  if (!membership || membership.status !== 'active' || !membership.tier) {
    return null
  }

  return membership
}

export function getNacomPassTierLabel(
  tier: NacomPassTier | null | undefined,
  language: Language
) {
  if (!tier) {
    return language === 'tr' ? 'Pass yok' : 'No Pass'
  }

  switch (tier) {
    case 'plus':
      return 'Plus'
    case 'premium':
      return 'Premium'
    case 'ultimate':
      return 'Ultimate'
    default:
      return language === 'tr' ? 'Pass yok' : 'No Pass'
  }
}

export function getNacomPassNameClass(membership: NacomPassMembership | null | undefined) {
  const activeMembership = getActiveNacomPassMembership(membership)

  if (!activeMembership?.tier) {
    return ''
  }

  if (activeMembership.tier === 'ultimate') {
    return 'nacom-pass-name nacom-pass-name-ultimate'
  }

  if (activeMembership.tier === 'premium') {
    return 'nacom-pass-name nacom-pass-name-premium'
  }

  return 'nacom-pass-name nacom-pass-name-plus'
}

export function getNacomPassSurfaceClass(
  membership: NacomPassMembership | null | undefined,
  preferences: NacomPassPreferences | null | undefined
) {
  const activeMembership = getActiveNacomPassMembership(membership)
  const activeRank = getNacomPassTierRank(activeMembership?.tier)
  const backgroundStyle =
    activeRank >= 2 ? preferences?.profile_background_style ?? 'default' : 'default'

  if (activeRank === 3 && backgroundStyle === 'rainbow') {
    return 'nacom-pass-surface nacom-pass-surface-rainbow'
  }

  switch (backgroundStyle) {
    case 'azure':
      return 'nacom-pass-surface nacom-pass-surface-azure'
    case 'emerald':
      return 'nacom-pass-surface nacom-pass-surface-emerald'
    case 'rose':
      return 'nacom-pass-surface nacom-pass-surface-rose'
    case 'sunset':
      return 'nacom-pass-surface nacom-pass-surface-sunset'
    case 'midnight':
      return 'nacom-pass-surface nacom-pass-surface-midnight'
    default:
      return activeRank > 0 ? 'nacom-pass-surface nacom-pass-surface-default' : ''
  }
}

export function getNacomPassAppThemeClass(
  membership: NacomPassMembership | null | undefined,
  preferences: NacomPassPreferences | null | undefined
) {
  const activeMembership = getActiveNacomPassMembership(membership)
  const activeRank = getNacomPassTierRank(activeMembership?.tier)

  if (activeRank < 2) {
    return ''
  }

  const backgroundStyle = preferences?.profile_background_style ?? 'default'

  if (activeRank === 3 && backgroundStyle === 'rainbow') {
    return 'nacom-pass-app-theme nacom-pass-app-theme-rainbow'
  }

  switch (backgroundStyle) {
    case 'azure':
      return 'nacom-pass-app-theme nacom-pass-app-theme-azure'
    case 'emerald':
      return 'nacom-pass-app-theme nacom-pass-app-theme-emerald'
    case 'rose':
      return 'nacom-pass-app-theme nacom-pass-app-theme-rose'
    case 'sunset':
      return 'nacom-pass-app-theme nacom-pass-app-theme-sunset'
    case 'midnight':
      return 'nacom-pass-app-theme nacom-pass-app-theme-midnight'
    default:
      return 'nacom-pass-app-theme nacom-pass-app-theme-default'
  }
}

export function getNacomPassAppGlowClass(
  membership: NacomPassMembership | null | undefined,
  preferences: NacomPassPreferences | null | undefined
) {
  const activeMembership = getActiveNacomPassMembership(membership)

  if (activeMembership?.tier !== 'ultimate') {
    return ''
  }

  if (preferences?.app_surface_effect === 'ultimate') {
    return 'nacom-pass-app-ultimate'
  }

  return 'nacom-pass-app-ultimate nacom-pass-app-ultimate-soft'
}

export function getNacomPassGlowClass(
  membership: NacomPassMembership | null | undefined,
  preferences: NacomPassPreferences | null | undefined
) {
  const activeMembership = getActiveNacomPassMembership(membership)

  if (activeMembership?.tier !== 'ultimate') {
    return ''
  }

  if (preferences?.app_surface_effect === 'ultimate') {
    return 'nacom-pass-ultimate-glow'
  }

  return 'nacom-pass-ultimate-glow nacom-pass-ultimate-glow-soft'
}

export function getNacomPassFontClass(
  membership: NacomPassMembership | null | undefined,
  preferences: NacomPassPreferences | null | undefined
) {
  const activeMembership = getActiveNacomPassMembership(membership)

  if (!activeMembership || getNacomPassTierRank(activeMembership.tier) < 2) {
    return ''
  }

  switch (preferences?.font_style) {
    case 'modern':
      return 'tracking-[-0.035em]'
    case 'editorial':
      return 'italic tracking-[-0.045em]'
    case 'mono':
      return 'font-mono tracking-[-0.015em]'
    default:
      return ''
  }
}
