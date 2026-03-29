import Image from 'next/image'
import { getInitials } from '../../lib/profile-utils'

type AvatarProps = {
  name: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  src?: string | null
}

const sizeClasses = {
  sm: 'h-11 w-11 text-sm',
  md: 'h-12 w-12 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
} as const

export function Avatar({ name, size = 'md', src }: AvatarProps) {
  const className = sizeClasses[size]

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[color:var(--border-soft)] bg-[linear-gradient(160deg,rgba(255,255,255,0.14),rgba(255,255,255,0.02))] font-semibold text-[color:var(--text-primary)] shadow-[var(--shadow-soft)] ${className}`}
    >
      <div className="absolute inset-[2px] rounded-full bg-[linear-gradient(145deg,var(--surface-elevated),var(--surface-panel))]" />
      {src ? (
        <Image
          alt={name}
          src={src}
          fill
          className="relative object-cover"
          sizes="96px"
          unoptimized
        />
      ) : (
        <span className="relative">{getInitials(name)}</span>
      )}
    </div>
  )
}
