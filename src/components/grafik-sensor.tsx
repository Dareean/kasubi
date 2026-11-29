'use client'

import { useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, BellRing, X } from 'lucide-react'
import { AlertRecord, ParameterPantau, ThresholdRule } from '@/lib/types'
import { TitikGrafikSensor } from '@/lib/db'
import { formatJamWita, formatWaktuWita } from '@/lib/waktu'
import { formatAngka } from '@/lib/utils'

interface Props {
  titik: TitikGrafikSensor[]
  thresholds: ThresholdRule[]
  alarms: AlertRecord[]
  rentang: 'hari_ini' | '7_hari' | '30_hari'
  onUbahRentang: (r: 'hari_ini' | '7_hari' | '30_hari') => void
  tampilkanGasMentah: boolean
  zonaWaktu?: string
}

export function GrafikSensorHistoris({
  titik,
  thresholds,
  alarms,
  rentang,
  onUbahRentang,
  tampilkanGasMentah,
  zonaWaktu = 'Asia/Makassar',
}: Props) {
  const [parameterAktif, setParameterAktif] = useState<
    'suhu' | 'kelembaban' | 'gas'
  >('suhu')
  const [alarmTerpilih, setAlarmTerpilih] = useState<AlertRecord | null>(null)

  const aturan = thresholds.find((t) => t.parameter === parameterAktif)
  const batasWaspada =
    aturan?.batas_waspada !== null && aturan?.batas_waspada !== undefined
      ? Number(aturan.batas_waspada)
      : null
  const batasBahaya =
    aturan?.batas_bahaya !== null && aturan?.batas_bahaya !== undefined
      ? Number(aturan.batas_bahaya)
      : null

  const satuan =
    parameterAktif === 'suhu'
      ? '°C'
      : parameterAktif === 'kelembaban'
        ? '%'
        : ' (MQ)'

  const dataGrafik = useMemo(() => {
    return titik.map((t) => {
      const d = new Date(t.waktu)
      const labelPendek =
        rentang === 'hari_ini'
          ? new Intl.DateTimeFormat('id-ID', {
              timeZone: zonaWaktu,
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            })
              .format(d)
              .replace(':', '.')
          : new Intl.DateTimeFormat('id-ID', {
              timeZone: zonaWaktu,
              day: '2-digit',
              month: 'short',
            }).format(d)

      return {
        ...t,
        labelWaktu: labelPendek,
        waktuLengkap: formatWaktuWita(t.waktu, zonaWaktu),
        nilaiUtama:
          parameterAktif === 'suhu'
            ? t.suhu
            : parameterAktif === 'kelembaban'
              ? t.kelembaban
              : t.gas,
      }
    })
  }, [titik, rentang, zonaWaktu, parameterAktif])

  // Pasangkan alarm pada rentang ini ke titik terdekat di grafik agar bisa diklik (Modul B)
  const titikAlarm = useMemo(() => {
    if (dataGrafik.length === 0) return []
    const relevan = alarms.filter(
      (a) => a.parameter === (parameterAktif as ParameterPantau)
    )
    return relevan.map((al) => {
      const targetMs = new Date(al.dibuat_pada).getTime()
      let terdekat = dataGrafik[0]
      let selisihMin = Math.abs(
        new Date(terdekat.waktu).getTime() - targetMs
      )
      for (const pt of dataGrafik) {
        const diff = Math.abs(new Date(pt.waktu).getTime() - targetMs)
        if (diff < selisihMin) {
          selisihMin = diff
          terdekat = pt
        }
      }
      return {
        alarm: al,
        waktu: terdekat.waktu,
        nilai:
          al.nilai_saat_kejadian !== null
            ? Number(al.nilai_saat_kejadian)
            : Number(terdekat.nilaiUtama ?? 0),
      }
    })
  }, [alarms, dataGrafik, parameterAktif])

  const judulParameter =
    parameterAktif === 'suhu'
      ? 'Grafik Suhu (°C) & DS18B20'
      : parameterAktif === 'kelembaban'
        ? 'Grafik Kelembaban Udara (%)'
        : tampilkanGasMentah
          ? 'Grafik Kualitas Udara / Gas (MQ)'
          : 'Grafik Kualitas Udara'

  const subjudulRentang =
    rentang === 'hari_ini'
      ? '24 Jam (WITA)'
      : rentang === '7_hari'
        ? '7 Hari Terakhir'
        : 'Ringkasan Per Jam (30 Hari)'

  return (
    <div className="bg-white rounded-[20px] p-5 space-y-4 flex flex-col justify-between h-full">
      <div className="space-y-3">
        {/* Heading baris atas sesuai kartu #80 FigCraft */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-[17px] font-semibold text-[#14201C] leading-snug">
              {judulParameter} —{' '}
              {rentang === 'hari_ini'
                ? '24 Jam'
                : rentang === '7_hari'
                  ? '7 Hari'
                  : '30 Hari'}
            </h3>
            <p className="text-[13px] text-[#5C6B66]">
              {subjudulRentang}
              {batasWaspada !== null &&
                ` • Waspada ${formatAngka(batasWaspada, parameterAktif === 'gas' ? 0 : 1)}${satuan}`}
              {batasBahaya !== null &&
                ` / Bahaya ${formatAngka(batasBahaya, parameterAktif === 'gas' ? 0 : 1)}${satuan}`}
            </p>
          </div>

          {/* Pilihan Rentang Waktu (Modul B) */}
          <div className="inline-flex rounded-xl bg-[#F5F7F6] p-1 self-start shrink-0">
            {(
              [
                { id: 'hari_ini', label: 'Hari Ini' },
                { id: '7_hari', label: '7 Hari' },
                { id: '30_hari', label: '30 Hari' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onUbahRentang(r.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  rentang === r.id
                    ? 'bg-white text-[#1F6F5C] shadow-xs font-semibold'
                    : 'text-[#5C6B66] hover:text-[#14201C]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pilihan Parameter */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8DFDC]/60 pb-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setParameterAktif('suhu')
                setAlarmTerpilih(null)
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                parameterAktif === 'suhu'
                  ? 'bg-[#DDEFE8] text-[#1F6F5C] font-semibold'
                  : 'bg-[#F5F7F6] text-[#5C6B66] hover:text-[#14201C]'
              }`}
            >
              Suhu Udara (°C)
            </button>
            <button
              type="button"
              onClick={() => {
                setParameterAktif('kelembaban')
                setAlarmTerpilih(null)
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                parameterAktif === 'kelembaban'
                  ? 'bg-[#DDEFE8] text-[#1F6F5C] font-semibold'
                  : 'bg-[#F5F7F6] text-[#5C6B66] hover:text-[#14201C]'
              }`}
            >
              Kelembaban (%)
            </button>
            <button
              type="button"
              onClick={() => {
                setParameterAktif('gas')
                setAlarmTerpilih(null)
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                parameterAktif === 'gas'
                  ? 'bg-[#DDEFE8] text-[#1F6F5C] font-semibold'
                  : 'bg-[#F5F7F6] text-[#5C6B66] hover:text-[#14201C]'
              }`}
            >
              Kualitas Udara {tampilkanGasMentah ? '(MQ)' : ''}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5C6B66]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#1F6F5C] inline-block rounded" />
              Utama
            </span>
            {parameterAktif === 'suhu' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#6FB09B] inline-block" />
                DS18B20
              </span>
            )}
            {batasWaspada !== null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#E59824] inline-block" />
                Waspada ({formatAngka(batasWaspada, parameterAktif === 'gas' ? 0 : 1)})
              </span>
            )}
            {batasBahaya !== null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#DC2626] inline-block" />
                Bahaya ({formatAngka(batasBahaya, parameterAktif === 'gas' ? 0 : 1)})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Kanvas Grafik Recharts Area + Kurva sesuai Plot #84 FigCraft */}
      <div className="h-56 sm:h-64 w-full">
        {dataGrafik.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-[#5C6B66] bg-[#F5F7F6] rounded-xl">
            Belum ada bacaan sensor pada rentang waktu ini.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={dataGrafik}
              margin={{ top: 10, right: 12, left: -14, bottom: 2 }}
            >
              <defs>
                <linearGradient id="kasubiAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1F6F5C" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#1F6F5C" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="#D8DFDC"
                strokeOpacity={0.75}
              />
              <XAxis
                dataKey="waktu"
                tickFormatter={(val) => {
                  const pt = dataGrafik.find((x) => x.waktu === val)
                  return pt?.labelWaktu ?? ''
                }}
                minTickGap={28}
                axisLine={{ stroke: '#5C6B66', strokeOpacity: 0.4 }}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#5C6B66' }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#5C6B66' }}
                width={44}
                unit={
                  parameterAktif === 'suhu'
                    ? '°'
                    : parameterAktif === 'kelembaban'
                      ? '%'
                      : ''
                }
                domain={['auto', 'auto']}
              />
              <Tooltip
                formatter={(value: unknown, name: unknown) => {
                  const num = Number(value)
                  if (Number.isNaN(num)) return ['—', String(name ?? 'Nilai')]
                  const des = parameterAktif === 'gas' ? 0 : 1
                  return [
                    `${formatAngka(num, des)}${satuan}`,
                    String(name ?? 'Bacaan'),
                  ]
                }}
                labelFormatter={(label) =>
                  formatWaktuWita(String(label), zonaWaktu)
                }
                contentStyle={{
                  borderRadius: '14px',
                  borderColor: '#D8DFDC',
                  fontSize: '12px',
                  color: '#14201C',
                }}
              />

              {batasWaspada !== null && (
                <ReferenceLine
                  y={batasWaspada}
                  stroke="#E59824"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
              )}

              {batasBahaya !== null && (
                <ReferenceLine
                  y={batasBahaya}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
              )}

              <Area
                type="monotone"
                dataKey="nilaiUtama"
                name={
                  parameterAktif === 'suhu'
                    ? 'Suhu Udara'
                    : parameterAktif === 'kelembaban'
                      ? 'Kelembaban'
                      : tampilkanGasMentah
                        ? 'Gas / Kualitas Udara'
                        : 'Kualitas Udara'
                }
                stroke="#1F6F5C"
                strokeWidth={2.5}
                fill="url(#kasubiAreaFill)"
                dot={false}
                activeDot={{ r: 5, fill: '#1F6F5C' }}
              />

              {parameterAktif === 'suhu' && (
                <Line
                  type="monotone"
                  dataKey="suhu_tanah"
                  name="Suhu DS18B20"
                  stroke="#6FB09B"
                  strokeWidth={2}
                  strokeDasharray="6 6"
                  dot={false}
                />
              )}

              {titikAlarm.map((ta) => (
                <ReferenceDot
                  key={ta.alarm.id}
                  x={ta.waktu}
                  y={ta.nilai}
                  r={6}
                  fill={ta.alarm.level === 'bahaya' ? '#DC2626' : '#E59824'}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  onClick={() => setAlarmTerpilih(ta.alarm)}
                  style={{ cursor: 'pointer' }}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Daftar Titik Kejadian Alarm pada Rentang Ini (Modul B) */}
      {alarms.length > 0 && (
        <div className="pt-3 border-t border-[#D8DFDC]/60 space-y-2">
          <div className="text-xs font-semibold text-[#5C6B66] flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-[#E59824]" />
            Titik Kejadian Alarm pada Rentang Ini (ketuk untuk lihat detail):
          </div>
          <div className="flex flex-wrap gap-2">
            {alarms.map((al) => {
              const aktif = alarmTerpilih?.id === al.id
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => setAlarmTerpilih(aktif ? null : al)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                    al.level === 'bahaya'
                      ? aktif
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#FBE9E4] text-[#B91C1C] hover:bg-[#F7D7CE]'
                      : aktif
                        ? 'bg-[#92400E] text-white'
                        : 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="uppercase font-semibold">{al.level}</span>
                  <span>• {al.parameter}</span>
                  <span>• {formatJamWita(al.dibuat_pada, zonaWaktu)}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {alarmTerpilih && (
        <div className="rounded-2xl bg-[#14201C] text-white p-4 text-xs sm:text-sm space-y-2 relative">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#6FB09B]">
              Detail Kejadian Alarm (
              {formatWaktuWita(alarmTerpilih.dibuat_pada, zonaWaktu)})
            </span>
            <button
              type="button"
              onClick={() => setAlarmTerpilih(null)}
              className="p-1 text-[#DDEFE8]/70 hover:text-white cursor-pointer"
              aria-label="Tutup detail alarm"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs bg-black/30 p-3 rounded-xl border border-white/10 text-[#DDEFE8]">
            {alarmTerpilih.pesan}
          </pre>
          <div className="flex flex-wrap gap-4 text-xs text-[#DDEFE8]/80">
            <span>
              Status Telegram:{' '}
              <strong className="text-white">
                {alarmTerpilih.telegram_terkirim
                  ? 'Terkirim'
                  : 'Tercatat di Dashboard (Token Bot belum aktif)'}
              </strong>
            </span>
            <span>
              Selesai:{' '}
              <strong className="text-white">
                {alarmTerpilih.selesai_pada
                  ? formatWaktuWita(alarmTerpilih.selesai_pada, zonaWaktu)
                  : 'Masih berlangsung'}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
