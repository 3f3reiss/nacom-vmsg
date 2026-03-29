'use client'

import { AnimatePresence, motion } from 'framer-motion'

export type ToastItem = {
  id: number
  message: string
  tone: 'success' | 'error' | 'info'
}

type ToastStackProps = {
  items: ToastItem[]
}

export function ToastStack({ items }: ToastStackProps) {
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[90] flex w-full max-w-[360px] flex-col gap-3">
      <AnimatePresence initial={false}>
        {items.map((item) => {
          const palette =
            item.tone === 'error'
              ? 'border-[color:var(--danger-soft)] bg-[rgba(58,12,22,0.94)] text-[color:var(--danger)]'
              : item.tone === 'success'
                ? 'border-[color:var(--success-soft)] bg-[rgba(10,35,30,0.94)] text-[color:var(--success)]'
                : 'border-[color:var(--border-strong)] bg-[rgba(9,22,39,0.94)] text-[color:var(--accent)]'

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: -14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`pointer-events-auto overflow-hidden rounded-[22px] border shadow-[var(--shadow-large)] backdrop-blur-xl ${palette}`}
            >
              <div className="flex items-start gap-3 px-4 py-3.5">
                <span className="mt-1 inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-current opacity-80" />
                <p className="text-sm leading-6">{item.message}</p>
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
