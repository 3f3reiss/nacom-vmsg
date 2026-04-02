type NoticeBannerProps = {
  message: string
  tone: 'success' | 'error' | 'info'
}

export function NoticeBanner({ message, tone }: NoticeBannerProps) {
  const palette =
    tone === 'error'
      ? 'border-[color:var(--danger-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--danger-soft)_92%,transparent),color-mix(in_srgb,var(--surface-elevated)_86%,transparent))] text-[color:var(--danger)]'
      : tone === 'success'
        ? 'border-[color:var(--success-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--success-soft)_92%,transparent),color-mix(in_srgb,var(--surface-elevated)_86%,transparent))] text-[color:var(--success)]'
        : 'border-[color:var(--border-strong)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent-soft)_94%,transparent),color-mix(in_srgb,var(--surface-elevated)_86%,transparent))] text-[color:var(--accent-strong)]'

  return (
    <div className={`rounded-[22px] border px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-sm ${palette}`}>
      <div className="flex items-start gap-3">
        <span className="mt-1 inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-current opacity-80" />
        <p className="text-sm leading-6 font-medium">{message}</p>
      </div>
    </div>
  )
}
