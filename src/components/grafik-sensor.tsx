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
import { BellRing, X } from 'lucide-react'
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
      ? ' °C'
      : parameterAktif === 'kelembaban'
        ? ' %'
        : ' MQ'

  const desimalAmbang = parameterAktif === 'gas' ? 0 : 1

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
      ? 'Grafik suhu & DS18B20'
      : parameterAktif === 'kelembaban'
        ? 'Grafik kelembaban udara'
        : tampilkanGasMentah
          ? 'Grafik kualitas udara / gas (MQ)'
          : 'Grafik kualitas udara'

  const subjudulRentang =
    rentang === 'hari_ini'
      ? '24 jam (WITA)'
      : rentang === '7_hari'
        ? '7 hari terakhir'
        : 'Ringkasan per jam (30 hari)'

  return (
    <div className="bg-white rounded-2xl border border-[#14201C]/[0.08] p-5 space-y-4 flex flex-col justify-between h-full">
      <div className="space-y-3">
        {/* Heading & rentang waktu */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-base font-medium text-[#14201C] leading-snug">
              {judulParameter}
            </h3>
            <p className="font-mono text-xs tabular-nums text-[#6F7C77]">
              {subjudulRentang}
              {batasWaspada !== null &&
                ` · Waspada ${formatAngka(batasWaspada, desimalAmbang)}${satuan}`}
              {batasBahaya !== null &&
                ` · Bahaya ${formatAngka(batasBahaya, desimalAmbang)}${satuan}`}
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-[#F6F7F6] border border-[#14201C]/[0.07] p-1 self-start shrink-0">
            {(
              [
                { id: 'hari_ini', label: 'Hari ini' },
                { id: '7_hari', label: '7 hari' },
                { id: '30_hari', label: '30 hari' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onUbahRentang(r.id)}
                className={`h-7 px-3 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  rentang === r.id
                    ? 'bg-white text-[#14201C] shadow-[0_1px_2px_rgba(20,32,28,0.06)]'
                    : 'text-[#515E59] hover:text-[#14201C]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pilihan parameter & legenda */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14201C]/[0.07] pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setParameterAktif('suhu')
                setAlarmTerpilih(null)
              }}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
                parameterAktif === 'suhu'
                  ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                  : 'bg-[#F6F7F6] text-[#515E59] hover:text-[#14201C]'
              }`}
            >
              Suhu udara (°C)
            </button>
            <button
              type="button"
              onClick={() => {
                setParameterAktif('kelembaban')
                setAlarmTerpilih(null)
              }}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
                parameterAktif === 'kelembaban'
                  ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                  : 'bg-[#F6F7F6] text-[#515E59] hover:text-[#14201C]'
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
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
                parameterAktif === 'gas'
                  ? 'bg-[#E6F2EE] text-[#1F6F5C]'
                  : 'bg-[#F6F7F6] text-[#515E59] hover:text-[#14201C]'
              }`}
            >
              Kualitas udara{tampilkanGasMentah ? ' (MQ)' : ''}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#6F7C77]">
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
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                <span className="w-2.5 h-0.5 bg-[#D97706] inline-block" />
                Waspada {formatAngka(batasWaspada, desimalAmbang)}
              </span>
            )}
            {batasBahaya !== null && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                <span className="w-2.5 h-0.5 bg-[#DC2626] inline-block" />
                Bahaya {formatAngka(batasBahaya, desimalAmbang)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Kanvas grafik Recharts */}
      <div className="h-64 sm:h-72 w-full">
        {dataGrafik.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-1 text-center bg-[#F6F7F6] border border-[#14201C]/[0.06] rounded-xl px-4">
            <div className="text-sm font-medium text-[#14201C]">
              Belum ada bacaan sensor pada rentang ini
            </div>
            <div className="text-xs text-[#6F7C77]">
              Pilih rentang 7 hari atau 30 hari untuk melihat riwayat sebelumnya
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={dataGrafik}
              margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
            >
              <defs>
                <linearGradient id="kasubiAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1F6F5C" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#1F6F5C" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="#14201C"
                strokeOpacity={0.07}
              />
              <XAxis
                dataKey="waktu"
                tickFormatter={(val) => {
                  const pt = dataGrafik.find((x) => x.waktu === val)
                  return pt?.labelWaktu ?? ''
                }}
                minTickGap={32}
                axisLine={{ stroke: '#14201C', strokeOpacity: 0.12 }}
                tickLine={false}
                tick={{
                  fontSize: 11,
                  fill: '#6F7C77',
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{
                  fontSize: 11,
                  fill: '#6F7C77',
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                }}
                width={46}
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
                  return [
                    `${formatAngka(num, desimalAmbang)}${satuan}`,
                    String(name ?? 'Bacaan'),
                  ]
                }}
                labelFormatter={(label) =>
                  formatWaktuWita(String(label), zonaWaktu)
                }
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: 'rgba(20, 32, 28, 0.12)',
                  fontSize: '12px',
                  color: '#14201C',
                  boxShadow: '0 4px 16px rgba(20, 32, 28, 0.08)',
                }}
              />

              {batasWaspada !== null && (
                <ReferenceLine
                  y={batasWaspada}
                  stroke="#D97706"
                  strokeDasharray="4 4"
                  strokeWidth={1.25}
                />
              )}

              {batasBahaya !== null && (
                <ReferenceLine
                  y={batasBahaya}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  strokeWidth={1.25}
                />
              )}

              <Area
                type="monotone"
                dataKey="nilaiUtama"
                name={
                  parameterAktif === 'suhu'
                    ? 'Suhu udara'
                    : parameterAktif === 'kelembaban'
                      ? 'Kelembaban'
                      : tampilkanGasMentah
                        ? 'Gas / Kualitas udara'
                        : 'Kualitas udara'
                }
                stroke="#1F6F5C"
                strokeWidth={2}
                fill="url(#kasubiAreaFill)"
                dot={false}
                activeDot={{ r: 4, fill: '#1F6F5C', stroke: '#FFFFFF', strokeWidth: 2 }}
              />

              {parameterAktif === 'suhu' && (
                <Line
                  type="monotone"
                  dataKey="suhu_tanah"
                  name="Suhu DS18B20"
                  stroke="#6FB09B"
                  strokeWidth={1.75}
                  strokeDasharray="5 5"
                  dot={false}
                />
              )}

              {titikAlarm.map((ta) => (
                <ReferenceDot
                  key={ta.alarm.id}
                  x={ta.waktu}
                  y={ta.nilai}
                  r={5}
                  fill={ta.alarm.level === 'bahaya' ? '#DC2626' : '#D97706'}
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

      {/* Daftar titik kejadian alarm */}
      {alarms.length > 0 && (
        <div className="pt-3 border-t border-[#14201C]/[0.07] space-y-2">
          <div className="text-xs text-[#6F7C77] flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-[#6F7C77]" strokeWidth={1.5} />
            <span>Kejadian alarm pada rentang ini</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {alarms.map((al) => {
              const aktif = alarmTerpilih?.id === al.id
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => setAlarmTerpilih(aktif ? null : al)}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                    al.level === 'bahaya'
                      ? aktif
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#FCECE8] text-[#B91C1C] hover:bg-[#F8DDD6]'
                      : aktif
                        ? 'bg-[#A16207] text-white'
                        : 'bg-[#FEF7E6] text-[#A16207] hover:bg-[#FDECC8]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      aktif
                        ? 'bg-white'
                        : al.level === 'bahaya'
                          ? 'bg-[#B91C1C]'
                          : 'bg-[#D97706]'
                    }`}
                  />
                  <span>{al.level === 'bahaya' ? 'Bahaya' : 'Waspada'}</span>
                  <span>· {al.parameter}</span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {formatJamWita(al.dibuat_pada, zonaWaktu)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {alarmTerpilih && (
        <div className="rounded-xl bg-[#14201C] text-[#EDEDED] p-4 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#6FB09B] font-mono tabular-nums">
              Detail alarm · {formatWaktuWita(alarmTerpilih.dibuat_pada, zonaWaktu)}
            </span>
            <button
              type="button"
              onClick={() => setAlarmTerpilih(null)}
              className="p-1 text-[#A1A1A6] hover:text-white transition-colors duration-150 cursor-pointer"
              aria-label="Tutup detail alarm"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs bg-black/30 p-3 rounded-lg border border-white/[0.08] text-[#EDEDED]">
            {alarmTerpilih.pesan}
          </pre>
          <div className="flex flex-wrap gap-4 text-xs text-[#A1A1A6]">
            <span>
              Telegram:{' '}
              <strong className="font-medium text-white">
                {alarmTerpilih.telegram_terkirim
                  ? 'Terkirim'
                  : 'Tercatat di dashboard'}
              </strong>
            </span>
            <span>
              Selesai:{' '}
              <strong className="font-medium font-mono tabular-nums text-white">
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
