import { Bell, Fan, Wind } from 'lucide-react'

const SAMPLE_CURVE =
  'M 20 128 C 62 126, 96 118, 132 104 C 168 90, 204 64, 242 52 C 270 43, 294 46, 320 68 C 352 94, 388 98, 444 94'

const SAMPLE_AREA = `${SAMPLE_CURVE} L 444 148 L 20 148 Z`

const ACTUATOR_PREVIEW = [
  { name: 'Exhaust Fan #1', mode: 'Auto', state: 'Nyala', active: true },
  { name: 'Kipas Sirkulasi #1', mode: 'Auto', state: 'Nyala', active: true },
  { name: 'Pompa Air Minum', mode: 'Manual', state: 'Mati', active: false },
] as const

export function HeroTelemetryPreview() {
  return (
    <div
      className="bg-white rounded-2xl border border-[#14201C]/[0.10] shadow-[0_12px_36px_rgba(20,32,28,0.06)] overflow-hidden"
      aria-label="Pratinjau panel pemantauan Smart Coop Palu"
    >
      {/* Header panel */}
      <div className="px-5 py-3 border-b border-[#14201C]/[0.08] flex items-center justify-between gap-3 bg-[#FAFBF9]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full bg-[#1F6F5C] shrink-0"
            aria-hidden="true"
          />
          <span className="text-sm font-medium text-[#14201C] truncate">
            Smart Coop Prototipe — Palu
          </span>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#6F7C77] shrink-0">
          ESP32 Online · 14.20 WITA
        </span>
      </div>

      <div className="p-5 space-y-5">
        {/* Tiga angka sensor utama */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3 space-y-1">
            <div className="text-xs text-[#515E59]">Suhu udara</div>
            <div className="font-mono text-xl sm:text-2xl font-medium tabular-nums text-[#14201C] leading-none">
              29,4 °C
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#1F6F5C]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C]" />
              <span>Aman ≤ 31,0 °C</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3 space-y-1">
            <div className="text-xs text-[#515E59]">Kelembaban</div>
            <div className="font-mono text-xl sm:text-2xl font-medium tabular-nums text-[#14201C] leading-none">
              68,5 %
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#1F6F5C]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C]" />
              <span>Ideal 60–75%</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3 space-y-1">
            <div className="text-xs text-[#515E59]">Kualitas udara</div>
            <div className="text-xl sm:text-2xl font-medium text-[#14201C] leading-none">
              Baik
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#515E59]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1F6F5C]" />
              <span>Amonia rendah</span>
            </div>
          </div>
        </div>

        {/* Grafik kurva suhu 24 jam dengan garis ambang presisi */}
        <div className="rounded-xl border border-[#14201C]/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[#14201C]">
                Suhu kandang 24 jam
              </div>
              <div className="font-mono text-[11px] tabular-nums text-[#6F7C77]">
                Waspada 31,0 °C · Bahaya 33,0 °C
              </div>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#1F6F5C] bg-[#E6F2EE] px-2 py-0.5 rounded-md">
              Interval 60 dtk
            </span>
          </div>

          <svg
            viewBox="0 0 464 168"
            className="w-full h-40 sm:h-44 overflow-visible"
            role="img"
            aria-label="Contoh grafik suhu kandang 24 jam dengan reaksi kipas otomatis saat suhu melewati 31 derajat"
          >
            <defs>
              <linearGradient id="kasubiHeroFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1F6F5C" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#1F6F5C" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            {/* Grid horizontal */}
            <line x1="20" y1="36" x2="444" y2="36" stroke="#14201C" strokeOpacity="0.06" />
            <line x1="20" y1="64" x2="444" y2="64" stroke="#14201C" strokeOpacity="0.06" />
            <line x1="20" y1="100" x2="444" y2="100" stroke="#14201C" strokeOpacity="0.06" />
            <line x1="20" y1="136" x2="444" y2="136" stroke="#14201C" strokeOpacity="0.08" />

            {/* Garis ambang bahaya 33,0°C */}
            <line
              x1="20"
              y1="38"
              x2="444"
              y2="38"
              stroke="#DC2626"
              strokeOpacity="0.55"
              strokeDasharray="4 4"
              strokeWidth="1.25"
            />
            <text
              x="444"
              y="33"
              textAnchor="end"
              fill="#B91C1C"
              fontSize="10"
              fontFamily="var(--font-jetbrains-mono), monospace"
            >
              33,0°
            </text>

            {/* Garis ambang waspada 31,0°C */}
            <line
              x1="20"
              y1="64"
              x2="444"
              y2="64"
              stroke="#D97706"
              strokeOpacity="0.65"
              strokeDasharray="4 4"
              strokeWidth="1.25"
            />
            <text
              x="444"
              y="59"
              textAnchor="end"
              fill="#A16207"
              fontSize="10"
              fontFamily="var(--font-jetbrains-mono), monospace"
            >
              31,0°
            </text>

            {/* Area dan garis utama */}
            <path d={SAMPLE_AREA} fill="url(#kasubiHeroFill)" />
            <path
              d={SAMPLE_CURVE}
              fill="none"
              stroke="#1F6F5C"
              strokeWidth="2.25"
              strokeLinecap="round"
            />

            {/* Titik kejadian kipas otomatis menyala */}
            <line
              x1="262"
              y1="26"
              x2="262"
              y2="47"
              stroke="#14201C"
              strokeOpacity="0.28"
              strokeWidth="1"
            />
            <circle
              cx="262"
              cy="47"
              r="4.5"
              fill="#D97706"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
            <g transform="translate(184, 4)">
              <rect
                x="0"
                y="0"
                width="156"
                height="22"
                rx="6"
                fill="#14201C"
              />
              <text
                x="78"
                y="14"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10"
                fontFamily="var(--font-instrument-sans), sans-serif"
              >
                13.15 · Kipas aktif otomatis
              </text>
            </g>

            {/* Titik pembacaan terkini */}
            <circle
              cx="444"
              cy="94"
              r="4.5"
              fill="#1F6F5C"
              stroke="#FFFFFF"
              strokeWidth="2"
            />

            {/* Label waktu sumbu X */}
            {[
              { x: 20, label: '06.00' },
              { x: 126, label: '09.00' },
              { x: 232, label: '12.00' },
              { x: 338, label: '15.00' },
              { x: 444, label: '18.00' },
            ].map((tick) => (
              <text
                key={tick.label}
                x={tick.x}
                y="160"
                textAnchor={
                  tick.x === 20 ? 'start' : tick.x === 444 ? 'end' : 'middle'
                }
                fill="#6F7C77"
                fontSize="10"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                {tick.label}
              </text>
            ))}
          </svg>
        </div>

        {/* Status aktuator & catatan produksi ringkas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#14201C] inline-flex items-center gap-1.5">
                <Fan className="w-3.5 h-3.5 text-[#6F7C77]" strokeWidth={1.5} />
                Aktuator kandang
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#1F6F5C]">
                2 / 3 aktif
              </span>
            </div>
            <div className="space-y-1.5">
              {ACTUATOR_PREVIEW.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="inline-flex items-center gap-2 text-[#14201C]">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        item.active ? 'bg-[#1F6F5C]' : 'bg-[#A3ADA9]'
                      }`}
                    />
                    {item.name}
                  </span>
                  <span
                    className={`font-mono text-[11px] ${
                      item.active ? 'text-[#1F6F5C]' : 'text-[#6F7C77]'
                    }`}
                  >
                    {item.mode} · {item.state}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#F6F7F6] border border-[#14201C]/[0.06] p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#14201C] inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#6F7C77]" strokeWidth={1.5} />
                Telegram &amp; telur
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#6F7C77]">
                6 ekor uji
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="rounded-lg bg-white border border-[#14201C]/[0.06] px-2.5 py-2 text-[11px] text-[#515E59] flex items-start gap-2">
                <Wind
                  className="w-3.5 h-3.5 text-[#1F6F5C] shrink-0 mt-0.5"
                  strokeWidth={1.5}
                />
                <span>
                  <span className="font-mono text-[#14201C]">13.42</span> · Suhu
                  turun ke <span className="font-mono text-[#14201C]">29,4 °C</span>,
                  kandang kembali aman
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs px-1">
                <span className="text-[#515E59]">Telur hari ini</span>
                <span className="font-mono font-medium tabular-nums text-[#14201C]">
                  5 butir · HDEP 83,3%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
