'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { aksiGantiPassword } from '@/app/actions'

// Q17: Halaman ganti kata sandi wajib saat login pertama
export default function GantiPasswordPage() {
  const router = useRouter()
  const [pass1, setPass1] = useState('')
  const [pass2, setPass2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  return (
    <div className="min-h-screen bg-[#F5F7F6] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-[24px] border border-[#D8DFDC]/80 p-6 sm:p-8 shadow-xs space-y-5">
        <div>
          <span className="inline-block text-[11px] font-semibold uppercase text-[#92400E] bg-[#FEF3C7] px-2.5 py-0.5 rounded-full mb-2">
            Keamanan Akun Pertama Kali Masuk
          </span>
          <h1 className="text-xl font-bold text-[#14201C]">
            Buat Kata Sandi Baru Anda
          </h1>
          <p className="text-xs text-[#5C6B66] mt-1 leading-relaxed">
            Anda saat ini masuk menggunakan kata sandi sementara dari Admin Tim
            Kasubi. Silakan ganti dengan kata sandi pribadi Anda sebelum
            mengakses dashboard kandang.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-[#FBE9E4] border border-[#B91C1C]/30 px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            if (pass1.length < 6) {
              setError('Kata sandi baru minimal 6 karakter.')
              return
            }
            if (pass1 !== pass2) {
              setError('Konfirmasi kata sandi tidak cocok.')
              return
            }
            startTransition(async () => {
              const res = await aksiGantiPassword(pass1)
              if (!res.ok) {
                setError(res.error ?? 'Gagal mengganti kata sandi.')
                return
              }
              router.push('/dashboard')
            })
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-[#14201C] mb-1">
              Kata Sandi Baru (minimal 6 karakter)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pass1}
              onChange={(e) => setPass1(e.target.value)}
              className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14201C] mb-1">
              Ulangi Kata Sandi Baru
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pass2}
              onChange={(e) => setPass2(e.target.value)}
              className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C]"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="w-full bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold py-3 rounded-xl text-sm transition disabled:opacity-50 cursor-pointer"
          >
            {isPending ? 'Menyimpan...' : 'Simpan Kata Sandi & Buka Dashboard'}
          </button>
        </form>
      </div>
    </div>
  )
}
