'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { aksiGantiPassword } from '@/app/actions'
import { KasubiMark } from '@/components/kasubi-mark'

export default function GantiPasswordPage() {
  const router = useRouter()
  const [pass1, setPass1] = useState('')
  const [pass2, setPass2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  return (
    <div className="min-h-screen bg-[#F6F7F6] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#14201C]/[0.09] shadow-[0_4px_20px_rgba(20,32,28,0.04)] p-6 sm:p-8 space-y-6 kasubi-enter">
        <div className="space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#E6F2EE] text-[#1F6F5C] flex items-center justify-center">
            <KasubiMark className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#A16207]">
              Keamanan akun pertama kali masuk
            </div>
            <h1 className="text-xl font-medium text-[#14201C]">
              Buat kata sandi baru
            </h1>
            <p className="text-xs text-[#515E59] leading-relaxed">
              Anda masuk menggunakan kata sandi sementara dari admin Tim
              Kasubi. Ganti dengan kata sandi pribadi sebelum membuka dashboard
              kandang.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-[#FCECE8] border border-[#B91C1C]/25 px-4 py-3 text-xs font-medium text-[#B91C1C]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            if (pass1.length < 6) {
              setError('Kata sandi baru minimal 6 karakter')
              return
            }
            if (pass1 !== pass2) {
              setError('Konfirmasi kata sandi tidak cocok')
              return
            }
            startTransition(async () => {
              const res = await aksiGantiPassword(pass1)
              if (!res.ok) {
                setError(res.error ?? 'Gagal mengganti kata sandi')
                return
              }
              router.push('/dashboard')
            })
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="pass-baru"
              className="block text-xs font-medium text-[#14201C] mb-1.5"
            >
              Kata sandi baru (minimal 6 karakter)
            </label>
            <input
              id="pass-baru"
              type="password"
              required
              minLength={6}
              value={pass1}
              onChange={(e) => setPass1(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] transition-colors duration-150"
            />
          </div>
          <div>
            <label
              htmlFor="pass-konfirmasi"
              className="block text-xs font-medium text-[#14201C] mb-1.5"
            >
              Ulangi kata sandi baru
            </label>
            <input
              id="pass-konfirmasi"
              type="password"
              required
              minLength={6}
              value={pass2}
              onChange={(e) => setPass2(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] transition-colors duration-150"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="w-full h-11 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium rounded-lg text-sm transition-colors duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {isPending ? 'Menyimpan' : 'Simpan kata sandi & buka dashboard'}
          </button>
        </form>
      </div>
    </div>
  )
}
