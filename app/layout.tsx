import type { Metadata } from 'next'
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'
import { AppPreferencesProvider } from '../components/providers/app-preferences-provider'

const plusJakarta = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  subsets: ['latin'],
})

const ibmPlexMono = IBM_Plex_Mono({
  variable: '--font-ibm-plex-mono',
  subsets: ['latin'],
  weight: ['400', '500'],
})

export const metadata: Metadata = {
  title: 'Nacom VMSG',
  description: 'Premium private messaging UI powered by Next.js and Supabase.',
}

const preferenceBootstrapScript = `
  (() => {
    try {
      const savedLanguage = localStorage.getItem('nacom-language');
      const savedTheme = localStorage.getItem('nacom-theme');
      const language = savedLanguage === 'en' ? 'en' : 'tr';
      const theme = savedTheme === 'light' ? 'light' : 'dark';
      document.documentElement.lang = language;
      document.documentElement.setAttribute('data-theme', theme);
    } catch (error) {
      document.documentElement.lang = 'tr';
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  })();
`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="tr" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferenceBootstrapScript }} />
      </head>
      <body
        className={`${plusJakarta.variable} ${ibmPlexMono.variable} min-h-screen bg-[color:var(--app-bg)] font-sans text-[color:var(--text-primary)] antialiased`}
      >
        <AppPreferencesProvider>{children}</AppPreferencesProvider>
      </body>
    </html>
  )
}
