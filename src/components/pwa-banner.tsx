'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { Download, Smartphone, X } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const subscribeNoop = () => () => {}

export function PwaRegisterAndBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  )

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {
          // Abaikan bila gagal di mode dev
        })
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () =>
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
  }, [])

  const isStandalone =
    !isClient ||
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)

  const isIOS =
    isClient &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream

  if (isStandalone || dismissed) return null
  if (!deferredPrompt && !isIOS) return null

  return (
    <div className="bg-[#14201C] text-white px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-3 border-b border-[#1F6F5C]/30">
      <div className="flex items-center gap-2.5">
        <Smartphone className="w-4 h-4 shrink-0 text-[#6FB09B]" />
        {deferredPrompt ? (
          <span>
            Pasang <strong>Web Kasubi</strong> di layar utama HP agar mudah
            dibuka seperti aplikasi.
          </span>
        ) : (
          <span>
            Di iPhone/iPad: ketuk tombol <strong>Bagikan (Share)</strong> lalu
            pilih <strong>&ldquo;Tambahkan ke Layar Utama&rdquo;</strong> untuk
            memasang PWA.
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {deferredPrompt && (
          <button
            type="button"
            onClick={async () => {
              await deferredPrompt.prompt()
              setDeferredPrompt(null)
            }}
            className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold px-3 py-1 rounded-full text-xs transition"
          >
            <Download className="w-3.5 h-3.5" />
            Pasang PWA
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Tutup"
          className="p-1 text-[#DDEFE8]/70 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
