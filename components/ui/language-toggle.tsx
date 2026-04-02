import { Language } from '../../lib/app-types'

type LanguageToggleProps = {
  value: Language
  onChange: (language: Language) => void
  label: string
  labels: {
    tr: string
    en: string
  }
}

export function LanguageToggle({ value, onChange, label, labels }: LanguageToggleProps) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--surface-muted)_92%,transparent),color-mix(in_srgb,var(--surface-elevated)_84%,transparent))] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-sm">
      <span className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
        {label}
      </span>
      {(['tr', 'en'] as const).map((language) => (
        <button
          key={language}
          type="button"
          onClick={() => onChange(language)}
          aria-pressed={value === language}
          className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
            value === language
              ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]'
              : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-elevated)] hover:text-[color:var(--text-primary)]'
          }`}
        >
          {language === 'tr' ? labels.tr : labels.en}
        </button>
      ))}
    </div>
  )
}
