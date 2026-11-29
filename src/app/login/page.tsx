'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react'
import { aksiLogin } from '@/app/actions'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function jalankanLogin(emailTarget: string, passTarget: string) {
    setError(null)
    startTransition(async () => {
      const res = await aksiLogin(emailTarget, passTarget)
      if (!res.ok) {
        setError(res.error ?? 'Gagal masuk.')
        return
      }
      if (res.wajibGantiPassword) {
        router.push('/ganti-password')
      } else {
        router.push('/dashboard')
      }
    })
  }

  return (
    <div className="min-h-screen bg-[#F5F7F6] flex flex-col justify-center items-center px-4 py-10">
      <div className="max-w-md w-full bg-white rounded-[24px] border border-[#D8DFDC]/80 p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#DDEFE8] text-[#1F6F5C] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-6 h-6"
              aria-hidden="true"
            >
              <path d="M3 17l6-7 4 5 3-3 5 5" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#14201C]">
              Masuk ke Web Kasubi
            </h1>
            <p className="text-xs text-[#5C6B66]">
              Pusat Kendali IoT Smart Coop — Tim &amp; Peternak
            </p>
          </div>
        </div>

        <p className="text-xs text-[#5C6B66] bg-[#F5F7F6] border border-[#D8DFDC]/80 rounded-xl p-3.5 leading-relaxed">
          Sesuai Bab 7.1 PRD, pendaftaran akun mandiri ditutup demi keamanan
          perangkat fisik kandang. Gunakan akun yang telah didaftarkan Admin Tim
          Kasubi.
        </p>

        {error && (
          <div className="rounded-xl bg-[#FBE9E4] border border-[#B91C1C]/30 px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            jalankanLogin(email, password)
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-[#14201C] mb-1">
              Alamat Email
            </label>
            <input
              type="email"
              required
              placeholder="nama@kasubi.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14201C] mb-1">
              Kata Sandi
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#D8DFDC] bg-[#F5F7F6] focus:bg-white focus:border-[#1F6F5C] outline-none px-3.5 py-2.5 text-sm text-[#14201C]"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full bg-[#1F6F5C] hover:bg-[#18594A] text-white font-semibold py-3 rounded-xl text-sm transition disabled:opacity-50 cursor-pointer"
          >
            {isPending ? 'Memeriksa akses...' : 'Masuk ke Dashboard Kandang'}
          </button>
        </form>

        {/* Pintasan Akun Pengujian Peran & Isolasi Antar-Kandang */}
        <div className="pt-4 border-t border-[#D8DFDC]/60 space-y-2.5">
          <div className="text-xs font-semibold text-[#14201C] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#1F6F5C]" />
            Akun Uji Peran &amp; Isolasi Kandang (1-Ketuk):
          </div>
          <div className="grid grid-cols-1 gap-2 text-xs">
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('dareean@kasubi.id')
                setPassword('kasubi2026')
                jalankanLogin('dareean@kasubi.id', 'kasubi2026')
              }}
              className="rounded-xl border border-[#6FB09B]/50 bg-[#DDEFE8] hover:bg-[#CEE7DD] p-2.5 text-left flex items-center justify-between transition cursor-pointer"
            >
              <div>
                <div className="font-semibold text-[#14201C]">
                  1. Admin Tim Kasubi (Dareean)
                </div>
                <div className="text-[11px] text-[#1F6F5C]">
                  Akses semua kandang, simulator ESP32, ambang, &amp; workshop
                </div>
              </div>
              <KeyRound className="w-4 h-4 text-[#1F6F5C] shrink-0" />
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('pak.r@kasubi.id')
                setPassword('peternak123')
                jalankanLogin('pak.r@kasubi.id', 'peternak123')
              }}
              className="rounded-xl border border-[#D8DFDC]/70 bg-[#F5F7F6] hover:bg-[#EBF0EE] p-2.5 text-left flex items-center justify-between transition cursor-pointer"
            >
              <div>
                <div className="font-semibold text-[#14201C]">
                  2. Peternak Kandang Prototipe Palu (Pak R)
                </div>
                <div className="text-[11px] text-[#5C6B66]">
                  Hanya melihat &amp; mengontrol Smart Coop Prototipe — Palu
                </div>
              </div>
              <UserCheck className="w-4 h-4 text-[#5C6B66] shrink-0" />
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('peternak.sigi@kasubi.id')
                setPassword('sigi123')
                jalankanLogin('peternak.sigi@kasubi.id', 'sigi123')
              }}
              className="rounded-xl border border-[#D8DFDC]/70 bg-[#F5F7F6] hover:bg-[#EBF0EE] p-2.5 text-left flex items-center justify-between transition cursor-pointer"
            >
              <div>
                <div className="font-semibold text-[#14201C]">
                  3. Peternak Kandang Pilot Sigi (Bu Siti)
                </div>
                <div className="text-[11px] text-[#5C6B66]">
                  Bukti isolasi data: tidak bisa melihat/mengontrol kandang Palu
                </div>
              </div>
              <Lock className="w-4 h-4 text-[#5C6B66] shrink-0" />
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('viewer@kasubi.id')
                setPassword('viewer123')
                jalankanLogin('viewer@kasubi.id', 'viewer123')
              }}
              className="rounded-xl border border-[#D8DFDC]/70 bg-[#F5F7F6] hover:bg-[#EBF0EE] p-2.5 text-left flex items-center justify-between transition cursor-pointer"
            >
              <div>
                <div className="font-semibold text-[#14201C]">
                  4. Pemantau / Viewer (Qhiran — RINOYA)
                </div>
                <div className="text-[11px] text-[#5C6B66]">
                  Hanya melihat monitoring &amp; grafik; tombol kontrol disembunyikan
                </div>
              </div>
              <UserCheck className="w-4 h-4 text-[#5C6B66] shrink-0" />
            </button>
          </div>
        </div>

        <div className="text-center pt-1">
          <Link
            href="/"
            className="text-xs font-medium text-[#5C6B66] hover:text-[#1F6F5C]"
          >
            ← Kembali ke Halaman Publik &amp; Pendaftaran Workshop
          </Link>
        </div>
      </div>
    </div>
  )
}
