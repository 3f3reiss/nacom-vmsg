'use client'

import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { Language, ThemeMode } from '../../lib/app-types'

type PreferencesContextValue = {
  language: Language
  setLanguage: (language: Language) => void
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
}

const STORAGE_KEYS = {
  language: 'nacom-language',
  theme: 'nacom-theme',
} as const

const PreferencesContext = createContext<PreferencesContextValue | undefined>(
  undefined
)

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') {
    return 'tr'
  }

  const savedLanguage = localStorage.getItem(STORAGE_KEYS.language) as Language | null

  if (savedLanguage === 'tr' || savedLanguage === 'en') {
    return savedLanguage
  }

  return document.documentElement.lang === 'en' ? 'en' : 'tr'
}

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'dark'
  }

  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) as ThemeMode | null

  if (savedTheme === 'dark' || savedTheme === 'light') {
    return savedTheme
  }

  return document.documentElement.getAttribute('data-theme') === 'light'
    ? 'light'
    : 'dark'
}

export function AppPreferencesProvider({
  children,
}: {
  children: ReactNode
}) {
  const [language, setLanguage] = useState<Language>(getInitialLanguage)
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.language, language)
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.theme, theme)
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      theme,
      setTheme,
    }),
    [language, theme]
  )

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  )
}

export function useAppPreferences() {
  const context = useContext(PreferencesContext)

  if (!context) {
    throw new Error(
      'useAppPreferences must be used within AppPreferencesProvider'
    )
  }

  return context
}
