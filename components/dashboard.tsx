"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TemperatureChart } from "@/components/temperature-chart";
import { isDeviceConnected } from "@/lib/device-status";
import { createClient } from "@/lib/supabase/browser";

type DashboardData = {
  configured: boolean;
  coop: { id: string; nama: string; zona_waktu: string } | null;
  device?: {
    id: string;
    nama: string;
    status_online: boolean;
    terakhir_kirim_pada: string | null;
  } | null;
  reading?: {
    suhu_c: number | null;
    kelembaban_pct: number | null;
    suhu_tanah_c: number | null;
    gas_nilai: number | null;
    dibaca_pada: string;
  } | null;
  thresholds?: { batas_waspada: number | null; batas_bahaya: number | null } | null;
  actuators?: Array<{
    jenis_aktuator: string;
    nomor_unit: number;
    menyala: boolean;
    mode: string;
  }>;
  eggsToday?: number | null;
  chart?: Array<{ suhu_c: number | null; dibaca_pada: string }>;
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short"
  }).format(new Date(value));
}

function relativeTime(value: string, now: number) {
  const difference = now - new Date(value).getTime();
  if (difference < 60_000) return "baru saja";
  const formatter = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" });
  if (difference < 60 * 60_000) return formatter.format(-Math.floor(difference / 60_000), "minute");
  if (difference < 24 * 60 * 60_000) return formatter.format(-Math.floor(difference / 3_600_000), "hour");
  return formatter.format(-Math.floor(difference / 86_400_000), "day");
}

function formatMetric(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(value);
}

export function Dashboard({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [now, setNow] = useState(0);

  const loadDashboard = useCallback(async () => {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error("Dashboard gagal dimuat.");
      const result = await response.json() as DashboardData;
      setData(result);
      setNow(Date.now());
      setLoadError("");
    } catch {
      setLoadError("Data belum dapat diperbarui. Dashboard akan mencoba kembali.");
    }
  }, [router]);

  useEffect(() => {
    const initialRequest = window.setTimeout(() => void loadDashboard(), 0);
    const timer = window.setInterval(() => void loadDashboard(), 30_000);
    return () => {
      window.clearTimeout(initialRequest);
      window.clearInterval(timer);
    };
  }, [loadDashboard]);

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (loadError && !data) {
    return (
      <main className="dashboard-shell">
        <p className="inline-notice" role="alert">{loadError}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="dashboard-shell">
        <div className="loading-panel" role="status">Memuat kondisi kandang...</div>
      </main>
    );
  }

  if (!data.coop) {
    return (
      <main className="dashboard-shell">
        <header className="topbar">
          <Link className="brand-lockup" href="/"><span className="brand-mark" aria-hidden="true">K</span><span>Kasubi</span></Link>
          <button className="quiet-button" onClick={signOut}>Keluar</button>
        </header>
        <section className="empty-coop">
          <p className="eyebrow">DASHBOARD</p>
          <h1>Belum ada kandang untuk akun ini</h1>
          <p className="muted-copy">Minta admin memberikan akses ke kandang Kasubi.</p>
        </section>
      </main>
    );
  }

  const device = data.device ?? null;
  const reading = data.reading ?? null;
  const lastSent = device?.terakhir_kirim_pada ?? null;
  const connected = isDeviceConnected(device?.status_online ?? false, lastSent, now);
  const hasOldReading = Boolean(reading && !connected);
  const temperature = reading?.suhu_c ?? null;
  const warning = data.thresholds?.batas_waspada ?? null;
  const danger = data.thresholds?.batas_bahaya ?? null;
  const status = temperature === null
    ? { label: "MENUNGGU DATA", className: "status-unknown" }
    : danger !== null && temperature >= danger
      ? { label: "BAHAYA", className: "status-danger" }
      : warning !== null && temperature >= warning
        ? { label: "WASPADA", className: "status-warning" }
        : { label: "AMAN", className: "status-safe" };

  const metricTiles = [
    { label: "Kelembapan", value: formatMetric(reading?.kelembaban_pct), unit: "%" },
    { label: "Gas", value: formatMetric(reading?.gas_nilai, 0), unit: "nilai sensor" },
    { label: "Suhu alas", value: formatMetric(reading?.suhu_tanah_c), unit: "°C" },
    {
      label: "Telur hari ini",
      value: data.eggsToday === null || data.eggsToday === undefined ? "—" : formatMetric(data.eggsToday, 0),
      unit: data.eggsToday === null || data.eggsToday === undefined ? "belum dicatat" : "butir"
    }
  ];

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <Link className="brand-lockup" href="/" aria-label="Kasubi, dashboard">
          <span className="brand-mark" aria-hidden="true">K</span>
          <span>Kasubi</span>
        </Link>
        <div className="account-actions">
          <span className="account-email">{userEmail}</span>
          <button className="quiet-button" onClick={signOut}>Keluar</button>
        </div>
      </header>

      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">MONITORING KANDANG</p>
          <h1>{data.coop.nama}</h1>
        </div>
        <span className={`connection-pill ${connected ? "connection-on" : "connection-off"}`}>
          <i aria-hidden="true" />
          {connected ? "Perangkat terhubung" : "Perangkat tidak terhubung"}
        </span>
      </div>

      {loadError && <p className="inline-notice" role="status">{loadError}</p>}

      {!connected && (
        <aside className="offline-banner" role="status">
          <strong>Perangkat tidak terhubung sejak {lastSent ? formatTime(lastSent) : "belum pernah mengirim data"}.</strong>
          <span>
            {hasOldReading
              ? " Angka yang tampil adalah data lama."
              : " Belum ada bacaan sensor yang diterima."}
          </span>
        </aside>
      )}

      <section className={`status-hero ${hasOldReading ? "is-stale" : ""}`} aria-labelledby="coop-status">
        <div className="status-hero-copy">
          <div className={`status-word ${status.className}`} id="coop-status">{status.label}</div>
          <p className="status-context">
            {hasOldReading ? "Data terakhir, bukan kondisi saat ini" : "Kondisi suhu kandang"}
          </p>
          <div className="temperature-reading">
            <span>{formatMetric(temperature, 1)}</span>
            <span className="temperature-unit">°C</span>
          </div>
          <p className="updated-copy">
            {reading?.dibaca_pada
              ? `Terakhir diperbarui ${relativeTime(reading.dibaca_pada, now)}`
              : "Belum ada bacaan suhu"}
          </p>
        </div>
        <div className="hero-detail">
          <span>Ambang suhu</span>
          <strong>{warning === null ? "Belum diatur" : `${formatMetric(warning, 0)}°C waspada`}</strong>
          <strong>{danger === null ? "Belum diatur" : `${formatMetric(danger, 0)}°C bahaya`}</strong>
          <span className="device-name">{device?.nama ?? "Perangkat belum terdaftar"}</span>
        </div>
      </section>

      <section className="metrics-grid" aria-label="Ringkasan kondisi kandang">
        {metricTiles.map((metric) => (
          <article className="metric-tile" key={metric.label}>
            <h2>{metric.label}</h2>
            <p className="metric-value">{metric.value}</p>
            <p className="metric-unit">{metric.unit}</p>
          </article>
        ))}
      </section>

      <section className="content-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RIWAYAT</p>
              <h2>Suhu hari ini</h2>
            </div>
            <span className="panel-unit">°C</span>
          </div>
          <TemperatureChart
            points={data.chart ?? []}
            warning={warning}
            danger={danger}
          />
        </article>

        <article className="panel equipment-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">PERANGKAT KANDANG</p>
              <h2>Status peralatan</h2>
            </div>
          </div>
          <div className="equipment-list">
            {["kipas", "pompa"].map((type) => {
              const actuator = data.actuators?.find((item) => item.jenis_aktuator === type);
              return (
                <div className="equipment-row" key={type}>
                  <div>
                    <strong>{type === "kipas" ? "Kipas" : "Pompa air"}</strong>
                    <span>{actuator ? `Mode ${actuator.mode}` : "Menunggu laporan perangkat"}</span>
                  </div>
                  <span className={`equipment-state ${actuator?.menyala ? "equipment-on" : ""}`}>
                    {actuator ? (actuator.menyala ? "MENYALA" : "MATI") : "—"}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="monitoring-note">Status ditampilkan dari laporan perangkat. Kontrol aktuator belum tersedia.</p>
        </article>
      </section>

      <footer className="dashboard-footer">
        <span>Waktu ditampilkan dalam WITA.</span>
        {reading?.dibaca_pada && <span>Waktu bacaan: {formatTime(reading.dibaca_pada)}</span>}
      </footer>
    </main>
  );
}
