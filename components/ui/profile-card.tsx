import { Profile } from '../../lib/app-types'
import { formatPresence, getProfileName } from '../../lib/profile-utils'
import { Avatar } from './avatar'

type ProfileCardProps = {
  title: string
  profile: Profile | null
  avatarUrl?: string | null
  language: 'tr' | 'en'
  badge: string
  description?: string
}

export function ProfileCard({
  title,
  profile,
  avatarUrl,
  language,
  badge,
  description,
}: ProfileCardProps) {
  return (
    <section className="premium-card rounded-[30px] p-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[color:var(--text-muted)]">
        {title}
      </p>

      {profile ? (
        <div className="mt-4 space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={getProfileName(profile)} src={avatarUrl} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-[color:var(--text-primary)]">
                {getProfileName(profile)}
              </h3>
              <p className="truncate text-sm text-[color:var(--text-secondary)]">
                @{profile.username}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="pill-label">
              {badge}
            </span>
            <span className="rounded-full bg-[color:var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[color:var(--accent-strong)]">
              {formatPresence(profile.last_seen_at, language)}
            </span>
          </div>

          <p className="text-sm leading-6 text-[color:var(--text-secondary)]">
            {profile.bio?.trim() || description}
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm leading-6 text-[color:var(--text-secondary)]">
          {description}
        </p>
      )}
    </section>
  )
}
