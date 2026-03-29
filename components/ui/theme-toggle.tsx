import { ThemeMode } from '../../lib/app-types'

type ThemeToggleProps = {
  value: ThemeMode
  onChange: (theme: ThemeMode) => void
  labels: {
    theme: string
    dark: string
    light: string
  }
}

export function ThemeToggle({ value, onChange, labels }: ThemeToggleProps) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-1.5">
      <span className="px-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
        {labels.theme}
      </span>
      {(['dark', 'light'] as const).map((theme) => (
        <button
          key={theme}
          type="button"
          onClick={() => onChange(theme)}
          aria-pressed={value === theme}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            value === theme
              ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]'
              : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-elevated)]'
          }`}
        >
          {theme === 'dark' ? labels.dark : labels.light}
        </button>
      ))}
    </div>
  )
}
