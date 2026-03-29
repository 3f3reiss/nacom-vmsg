type NoticeBannerProps = {
  message: string
  tone: 'success' | 'error' | 'info'
}

export function NoticeBanner({ message, tone }: NoticeBannerProps) {
  const palette =
    tone === 'error'
      ? 'border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] text-[color:var(--danger)]'
      : tone === 'success'
        ? 'border-[color:var(--success-soft)] bg-[color:var(--success-soft)] text-[color:var(--success)]'
        : 'border-[color:var(--border-strong)] bg-[color:var(--accent-soft)] text-[color:var(--accent-strong)]'

  return (
    <div className={`rounded-[20px] border px-4 py-3 ${palette}`}>
      <div className="flex items-start gap-3">
        <span className="mt-1 inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-current opacity-80" />
        <p className="text-sm leading-6">{message}</p>
      </div>
    </div>
  )
}
