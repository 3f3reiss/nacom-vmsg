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
    <div className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-1.5">
      <span className="px-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
        {label}
      </span>
      {(['tr', 'en'] as const).map((language) => (
        <button
          key={language}
          type="button"
          onClick={() => onChange(language)}
          aria-pressed={value === language}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            value === language
              ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-[color:var(--accent-contrast)] shadow-[var(--shadow-accent)]'
              : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--surface-elevated)]'
          }`}
        >
          {language === 'tr' ? labels.tr : labels.en}
        </button>
      ))}
    </div>
  )
}
