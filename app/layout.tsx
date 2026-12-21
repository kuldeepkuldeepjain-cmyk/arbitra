import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'AlgoBot — AI-assisted market intelligence',
  description: 'Scan markets, understand risk, and manage disciplined trading workflows with AlgoBot.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'AlgoBot',
  },
  icons: {
    icon: [
      {
        url: '/algobot-logo.png',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/algobot-logo.png',
        sizes: '192x192',
        type: 'image/png',
      },

    ],
    shortcut: '/algobot-logo.png',
    apple: '/algobot-logo.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#2769f6',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
}


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${inter.className} bg-background text-foreground`}>
      <head>
        <link rel="icon" href="/algobot-logo.png" sizes="32x32" type="image/png" />
        <link rel="shortcut icon" href="/algobot-logo.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="AlgoBot" />
      </head>
      <body className="antialiased bg-background font-sans text-foreground">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}


