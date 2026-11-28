import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function getWitaDayStart(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const utcMidnight = Date.UTC(Number(value("year")), Number(value("month")) - 1, Number(value("day")));
  return new Date(utcMidnight - 8 * 60 * 60 * 1000).toISOString();
}

function getWitaDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Sesi login tidak valid." }, { status: 401 });
    }

    const { data: coop, error: coopError } = await supabase
      .from("coops")
      .select("id,nama,zona_waktu")
      .order("dibuat_pada", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (coopError) {
      throw new Error("Data kandang gagal dimuat.");
    }
    if (!coop) {
      return NextResponse.json({ configured: true, coop: null });
    }

    const [deviceResult, thresholdResult, actuatorResult, productionResult] = await Promise.all([
      supabase
        .from("devices")
        .select("id,nama,status_online,terakhir_kirim_pada")
        .eq("coop_id", coop.id)
        .order("dibuat_pada", { ascending: true })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("thresholds")
        .select("batas_waspada,batas_bahaya")
        .eq("coop_id", coop.id)
        .eq("parameter", "suhu")
        .eq("aktif", true)
        .maybeSingle(),
      supabase
        .from("actuator_states")
        .select("jenis_aktuator,nomor_unit,menyala,mode,diperbarui_pada")
        .eq("coop_id", coop.id)
        .order("jenis_aktuator", { ascending: true }),
      supabase
        .from("production_logs")
        .select("telur_butir")
        .eq("coop_id", coop.id)
        .eq("tanggal", getWitaDate(new Date()))
        .maybeSingle()
    ]);

    if (deviceResult.error || thresholdResult.error || actuatorResult.error || productionResult.error) {
      throw new Error("Ringkasan kandang gagal dimuat.");
    }

    const device = deviceResult.data;
    const [readingResult] = device
      ? await Promise.all([
          supabase
            .from("sensor_readings")
            .select("suhu_c,kelembaban_pct,suhu_tanah_c,gas_nilai,kipas_aktif,pompa_aktif,dibaca_pada")
            .eq("device_id", device.id)
            .order("dibaca_pada", { ascending: false })
            .limit(1)
            .maybeSingle()
        ])
      : [{ data: null, error: null }];

    const startOfDay = getWitaDayStart(new Date());
    const chartResult = device
      ? await supabase.rpc("dashboard_temperature_points", {
          p_device_id: device.id,
          p_start: startOfDay
        })
      : { data: [], error: null };

    if (readingResult.error || chartResult.error) {
      throw new Error("Bacaan sensor gagal dimuat.");
    }

    return NextResponse.json({
      configured: true,
      coop,
      device,
      reading: readingResult.data,
      thresholds: thresholdResult.data,
      actuators: actuatorResult.data ?? [],
      eggsToday: productionResult.data?.telur_butir ?? null,
      chart: (chartResult.data ?? []).reverse()
    });
  } catch {
    return NextResponse.json({ error: "Dashboard gagal dimuat. Coba lagi sebentar." }, { status: 500 });
  }
}
