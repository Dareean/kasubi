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
    <div className="bg-[#14201C] text-[#EDEDED] px-4 py-2 text-xs flex items-center justify-between gap-3 border-b border-white/[0.08]">
      <div className="flex items-center gap-2 min-w-0">
        <Smartphone className="w-4 h-4 shrink-0 text-[#6FB09B]" strokeWidth={1.5} />
        {deferredPrompt ? (
          <span className="truncate">
            Pasang <strong className="font-medium text-white">Kasubi</strong> di
            layar utama ponsel untuk akses cepat
          </span>
        ) : (
          <span className="truncate">
            Di iPhone/iPad: ketuk <strong className="font-medium text-white">Bagikan</strong>{' '}
            lalu pilih <strong className="font-medium text-white">Tambahkan ke Layar Utama</strong>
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
            className="inline-flex items-center gap-1.5 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium h-7 px-3 rounded-md text-xs transition-colors duration-150 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            Pasang
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Tutup banner pemasangan"
          className="p-1 text-[#A1A1A6] hover:text-white transition-colors duration-150 cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}
