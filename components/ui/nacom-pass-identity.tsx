import { Language, NacomPassMembership } from '../../lib/app-types'
import {
  getActiveNacomPassMembership,
  getNacomPassNameClass,
  getNacomPassTierLabel,
} from '../../lib/nacom-pass'

type NacomPassIdentityProps = {
  name: string
  membership?: NacomPassMembership | null
  language: Language
  size?: 'sm' | 'md' | 'lg'
  showTier?: boolean
  className?: string
}

const sizeClassMap = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-lg',
} as const

const badgeSizeMap = {
  sm: 'h-4 w-4 text-[10px]',
  md: 'h-4.5 w-4.5 text-[10px]',
  lg: 'h-5 w-5 text-[11px]',
} as const

export function NacomPassIdentity({
  name,
  membership,
  language,
  size = 'md',
  showTier = false,
  className = '',
}: NacomPassIdentityProps) {
  const activeMembership = getActiveNacomPassMembership(membership)
  const tierLabel = activeMembership
    ? getNacomPassTierLabel(activeMembership.tier, language)
    : null

  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-2 ${className}`}>
      <span
        className={`truncate font-semibold ${sizeClassMap[size]} ${getNacomPassNameClass(membership) || 'text-[color:var(--text-primary)]'}`}
      >
        {name}
      </span>

      {activeMembership ? (
        <span
          className={`nacom-pass-verified inline-flex shrink-0 items-center justify-center rounded-full ${badgeSizeMap[size]}`}
          aria-label={`${tierLabel} verified`}
          title={`${tierLabel} verified`}
        >
          ✓
        </span>
      ) : null}

      {activeMembership && showTier ? (
        <span className="nacom-pass-tier-chip shrink-0">{tierLabel}</span>
      ) : null}
    </div>
  )
}
