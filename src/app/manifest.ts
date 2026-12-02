import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Web Kasubi — Dashboard IoT Smart Coop',
    short_name: 'Kasubi Smart Coop',
    description:
      'Sistem monitoring dan kontrol kandang ayam petelur skala rumah tangga berbasis Internet of Things (IoT)',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#F5F7F6',
    theme_color: '#1F6F5C',
    orientation: 'portrait-primary',
    lang: 'id-ID',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  }
}
