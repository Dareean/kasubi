import type { Metadata, Viewport } from 'next'
import { Instrument_Sans, JetBrains_Mono } from 'next/font/google'
import './globals.css'

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-instrument-sans',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Kasubi — Smart Coop IoT',
  description:
    'Pemantauan suhu, kelembaban, kualitas udara, kendali kipas otomatis, dan catatan produksi telur harian untuk kandang ayam petelur rumah tangga di Kota Palu.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Kasubi Smart Coop',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
}

export const viewport: Viewport = {
  themeColor: '#1F6F5C',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      className={`${instrumentSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-[#F6F7F6] text-[#14201C] selection:bg-[#E6F2EE] selection:text-[#14201C]">
        {children}
      </body>
    </html>
  )
}
