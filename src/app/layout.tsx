import type { Metadata, Viewport } from 'next'
import { Poppins, JetBrains_Mono } from 'next/font/google'
import './globals.css'

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Web Kasubi — Dashboard IoT Smart Coop',
  description:
    'Sistem monitoring dan kontrol kandang ayam petelur skala rumah tangga berbasis Internet of Things (IoT) — Tim Kasubi (SAUDAGRO, Sekolah Tani Muda Indonesia, RINOYA UNTAD).',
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
      className={`${poppins.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-[#F5F7F6] text-[#14201C] selection:bg-[#DDEFE8] selection:text-[#14201C]">
        {children}
      </body>
    </html>
  )
}
