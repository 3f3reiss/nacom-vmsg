type BrandMarkProps = {
  label: string
  caption?: string
  compact?: boolean
}

export function BrandMark({ label, caption, compact = false }: BrandMarkProps) {
  return (
    <div className={`brand-mark-shell flex items-center transition-all duration-200 ease-out ${compact ? 'gap-3' : 'gap-4'}`}>
      <div
        className={`brand-mark-badge relative flex shrink-0 items-center justify-center overflow-hidden border border-[color:var(--border-soft)] shadow-[var(--shadow-soft)] transition-all duration-200 ease-out ${
          compact ? 'h-11 w-11 rounded-[1.15rem]' : 'h-12 w-12 rounded-[1.35rem]'
        }`}
      >
        <div className="brand-mark-badge-glow absolute inset-0" />
        <div className="absolute inset-[2px] rounded-[inherit] bg-[linear-gradient(145deg,var(--surface-elevated),color-mix(in_srgb,var(--surface-panel)_88%,transparent))]" />
        <div
          className={`absolute bg-[linear-gradient(145deg,var(--accent),var(--accent-strong))] opacity-95 ${
            compact ? 'inset-[7px] rounded-[0.78rem]' : 'inset-[8px] rounded-[0.88rem]'
          }`}
        />
        <div className="absolute inset-x-[22%] top-[18%] h-[1px] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.72),transparent)]" />
        <div className="relative flex items-center gap-1 text-[13px] font-bold tracking-[0.22em] text-[color:var(--accent-contrast)]">
          <span>N</span>
          <span>V</span>
        </div>
      </div>

      <div className="min-w-0">
        <p
          className={`truncate font-semibold tracking-[-0.03em] text-[color:var(--text-primary)] ${
            compact ? 'text-[1rem]' : 'text-[1.16rem]'
          }`}
        >
          {label}
        </p>
        {caption ? (
          <p
            className={`truncate uppercase tracking-[0.26em] text-[color:var(--text-muted)] ${
              compact ? 'mt-0.5 text-[10px]' : 'mt-1 text-[10.5px]'
            }`}
          >
            {caption}
          </p>
        ) : null}
      </div>
    </div>
  )
}
