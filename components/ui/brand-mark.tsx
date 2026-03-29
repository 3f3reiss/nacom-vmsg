type BrandMarkProps = {
  label: string
  caption?: string
  compact?: boolean
}

export function BrandMark({ label, caption, compact = false }: BrandMarkProps) {
  return (
    <div className={`flex items-center ${compact ? 'gap-3' : 'gap-4'}`}>
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--border-soft)] bg-[linear-gradient(160deg,rgba(255,255,255,0.16),rgba(255,255,255,0.02))] shadow-[var(--shadow-soft)]">
        <div className="absolute inset-[2px] rounded-[14px] bg-[linear-gradient(145deg,var(--surface-elevated),var(--surface-panel))]" />
        <div className="absolute inset-[7px] rounded-[10px] bg-[linear-gradient(145deg,var(--accent),var(--accent-strong))] opacity-95" />
        <div className="relative flex items-center gap-1 text-[13px] font-bold tracking-[0.22em] text-[color:var(--accent-contrast)]">
          <span>N</span>
          <span>V</span>
        </div>
      </div>

      <div className="min-w-0">
        <p
          className={`${compact ? 'text-[0.98rem]' : 'text-lg'} truncate font-semibold tracking-[-0.02em] text-[color:var(--text-primary)]`}
        >
          {label}
        </p>
        {caption ? (
          <p className="mt-0.5 truncate text-[10px] uppercase tracking-[0.24em] text-[color:var(--text-muted)]">
            {caption}
          </p>
        ) : null}
      </div>
    </div>
  )
}
