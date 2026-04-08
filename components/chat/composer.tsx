import { KeyboardEvent } from 'react'
import { NoticeBanner } from '../ui/notice-banner'

type ComposerProps = {
  value: string
  placeholder: string
  hint: string
  recipientName?: string | null
  disabled?: boolean
  sending: boolean
  sendLabel: string
  sendingLabel: string
  errorMessage?: string
  onChange: (value: string) => void
  onSubmit: () => void
  onFocus?: () => void
  onBlur?: () => void
}

export function Composer({
  value,
  placeholder,
  hint,
  recipientName,
  disabled,
  sending,
  sendLabel,
  sendingLabel,
  errorMessage,
  onChange,
  onSubmit,
  onFocus,
  onBlur,
}: ComposerProps) {
  function handleSubmit(source: 'button' | 'enter') {
    console.debug('[Composer] submit triggered', {
      source,
      valueLength: value.length,
      trimmedValueLength: value.trim().length,
      disabled: Boolean(disabled),
      sending,
    })
    onSubmit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      console.debug('[Composer] enter key submit event', {
        valueLength: value.length,
        trimmedValueLength: value.trim().length,
        disabled: Boolean(disabled),
        sending,
      })
      handleSubmit('enter')
    }
  }

  return (
    <div className="composer-shell shrink-0 overflow-hidden rounded-[24px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="composer-eyebrow text-[10px] font-semibold uppercase tracking-[0.28em] text-[color:var(--text-muted)]">
            {recipientName || hint}
          </p>
          <p className="composer-hint mt-2 text-sm text-[color:var(--text-secondary)]">{hint}</p>
        </div>

        <div className="composer-status-chip hidden items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-secondary)] sm:inline-flex">
          <span
            className={`h-2 w-2 rounded-full ${
              sending ? 'bg-[color:var(--accent)]' : 'bg-[color:var(--success)]'
            }`}
          />
          {sending ? sendingLabel : sendLabel}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="composer-input-shell min-h-[7rem] flex-1 rounded-[20px] border border-[color:var(--border-soft)] bg-[color:var(--surface-canvas)] p-2">
          <textarea
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={onFocus}
            onBlur={onBlur}
            placeholder={placeholder}
            disabled={disabled}
            rows={3}
            className="textarea-field min-h-[5.8rem] resize-none border-transparent bg-transparent text-sm leading-6 shadow-none disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            console.debug('[Composer] send button click', {
              valueLength: value.length,
              trimmedValueLength: value.trim().length,
              disabled: Boolean(disabled),
              sending,
            })
            handleSubmit('button')
          }}
          disabled={disabled || !value.trim() || sending}
          className="primary-button composer-submit h-14 min-w-[150px] rounded-[18px] px-5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? sendingLabel : sendLabel}
        </button>
      </div>

      {errorMessage ? (
        <div className="mt-3">
          <NoticeBanner message={errorMessage} tone="error" />
        </div>
      ) : null}
    </div>
  )
}
