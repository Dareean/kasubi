'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react'
import { aksiLogin } from '@/app/actions'
import { KasubiMark } from '@/components/kasubi-mark'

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
        setError(res.error ?? 'Gagal masuk')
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
    <div className="min-h-screen bg-[#F6F7F6] flex flex-col justify-center items-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#14201C]/[0.09] shadow-[0_4px_20px_rgba(20,32,28,0.04)] p-6 sm:p-8 space-y-6 kasubi-enter">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E6F2EE] text-[#1F6F5C] flex items-center justify-center shrink-0">
            <KasubiMark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-medium text-[#14201C] leading-tight">
              Masuk ke Kasubi
            </h1>
            <p className="text-xs text-[#515E59] mt-0.5">
              Pusat kendali Smart Coop untuk tim dan peternak
            </p>
          </div>
        </div>

        <p className="text-xs text-[#515E59] bg-[#F6F7F6] border border-[#14201C]/[0.07] rounded-xl p-4 leading-relaxed">
          Pendaftaran akun mandiri ditutup demi keamanan perangkat fisik
          kandang. Gunakan akun yang telah didaftarkan oleh admin Tim Kasubi.
        </p>

        {error && (
          <div className="rounded-lg bg-[#FCECE8] border border-[#B91C1C]/25 px-4 py-3 text-xs font-medium text-[#B91C1C]">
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
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-[#14201C] mb-1.5"
            >
              Alamat email
            </label>
            <input
              id="login-email"
              type="email"
              required
              placeholder="nama@kasubi.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] placeholder:text-[#6F7C77] transition-colors duration-150"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[#14201C] mb-1.5"
            >
              Kata sandi
            </label>
            <input
              id="login-password"
              type="password"
              required
              placeholder="Masukkan kata sandi"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#14201C]/[0.12] bg-[#F6F7F6] focus:bg-white focus:border-[#1F6F5C] focus:outline-none focus:ring-2 focus:ring-[#1F6F5C]/20 px-3 text-sm text-[#14201C] placeholder:text-[#6F7C77] transition-colors duration-150"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full h-11 bg-[#1F6F5C] hover:bg-[#18594A] text-white font-medium rounded-lg text-sm transition-colors duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {isPending ? 'Memeriksa akses' : 'Masuk ke dashboard'}
          </button>
        </form>

        {/* Pintasan akun uji peran & isolasi antar-kandang */}
        <div className="pt-5 border-t border-[#14201C]/[0.08] space-y-3">
          <div className="text-xs font-medium text-[#515E59] flex items-center gap-2">
            <ShieldCheck
              className="w-4 h-4 text-[#6F7C77] shrink-0"
              strokeWidth={1.5}
            />
            <span>Masuk cepat akun uji</span>
          </div>

          <div className="space-y-2 text-xs">
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('dareean@kasubi.id')
                setPassword('kasubi2026')
                jalankanLogin('dareean@kasubi.id', 'kasubi2026')
              }}
              className="w-full rounded-xl border border-[#1F6F5C]/25 bg-[#E6F2EE]/60 hover:bg-[#E6F2EE] p-3 text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40"
            >
              <div className="min-w-0">
                <div className="font-medium text-[#14201C] flex items-center gap-2">
                  <span>Dareean</span>
                  <span className="font-mono text-[11px] text-[#1F6F5C]">
                    Admin
                  </span>
                </div>
                <div className="text-[11px] text-[#515E59] mt-0.5">
                  Semua kandang, simulator ESP32, ambang, dan workshop
                </div>
              </div>
              <KeyRound
                className="w-4 h-4 text-[#1F6F5C] shrink-0"
                strokeWidth={1.5}
              />
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('pak.r@kasubi.id')
                setPassword('peternak123')
                jalankanLogin('pak.r@kasubi.id', 'peternak123')
              }}
              className="w-full rounded-xl border border-[#14201C]/[0.08] bg-[#F6F7F6] hover:bg-[#EFF2F0] p-3 text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40"
            >
              <div className="min-w-0">
                <div className="font-medium text-[#14201C] flex items-center gap-2">
                  <span>Pak R</span>
                  <span className="font-mono text-[11px] text-[#6F7C77]">
                    Prototipe Palu
                  </span>
                </div>
                <div className="text-[11px] text-[#515E59] mt-0.5">
                  Melihat dan mengontrol Smart Coop Prototipe Palu
                </div>
              </div>
              <UserCheck
                className="w-4 h-4 text-[#6F7C77] shrink-0"
                strokeWidth={1.5}
              />
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('peternak.sigi@kasubi.id')
                setPassword('sigi123')
                jalankanLogin('peternak.sigi@kasubi.id', 'sigi123')
              }}
              className="w-full rounded-xl border border-[#14201C]/[0.08] bg-[#F6F7F6] hover:bg-[#EFF2F0] p-3 text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40"
            >
              <div className="min-w-0">
                <div className="font-medium text-[#14201C] flex items-center gap-2">
                  <span>Bu Siti</span>
                  <span className="font-mono text-[11px] text-[#6F7C77]">
                    Pilot Sigi
                  </span>
                </div>
                <div className="text-[11px] text-[#515E59] mt-0.5">
                  Isolasi data: hanya mengakses kandang Pilot Sigi
                </div>
              </div>
              <Lock
                className="w-4 h-4 text-[#6F7C77] shrink-0"
                strokeWidth={1.5}
              />
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setEmail('viewer@kasubi.id')
                setPassword('viewer123')
                jalankanLogin('viewer@kasubi.id', 'viewer123')
              }}
              className="w-full rounded-xl border border-[#14201C]/[0.08] bg-[#F6F7F6] hover:bg-[#EFF2F0] p-3 text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6F5C]/40"
            >
              <div className="min-w-0">
                <div className="font-medium text-[#14201C] flex items-center gap-2">
                  <span>Qhiran — RINOYA</span>
                  <span className="font-mono text-[11px] text-[#6F7C77]">
                    Pemantau
                  </span>
                </div>
                <div className="text-[11px] text-[#515E59] mt-0.5">
                  Hanya memantau grafik dan sensor tanpa tombol kontrol
                </div>
              </div>
              <UserCheck
                className="w-4 h-4 text-[#6F7C77] shrink-0"
                strokeWidth={1.5}
              />
            </button>
          </div>
        </div>

        <div className="text-center pt-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#515E59] hover:text-[#14201C] transition-colors duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
            Kembali ke halaman publik &amp; workshop
          </Link>
        </div>
      </div>
    </div>
  )
}
