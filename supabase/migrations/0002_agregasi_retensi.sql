-- =====================================================================
-- Web Kasubi — Fungsi agregasi, retensi, grafik, dan ambang awal
-- Acuan: PRD 7.3 (retensi & agregasi), Bab 10 (contoh ambang awal), Modul B
-- =====================================================================

-- ---------------------------------------------------------------------
-- Ambang awal otomatis untuk setiap kandang baru (contoh dari PRD Bab 10;
-- bukan angka final — admin mengubahnya dari dashboard).
-- Ambang gas sengaja dikosongkan: menunggu nilai kalibrasi MQ dari tim IoT.
-- ---------------------------------------------------------------------
create or replace function public.buat_ambang_awal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.thresholds (coop_id, parameter, batas_waspada, batas_bahaya, aksi_aktuator,
                                 durasi_waspada_menit, durasi_bahaya_menit, histeresis_menit)
  values
    (new.id, 'suhu',              30,   32,   '{kipas,exhaust}', 10, 5, 5),
    (new.id, 'gas',               null, null, '{exhaust}',       10, 5, 5),
    (new.id, 'kelembaban',        80,   null, '{}',              30, 0, 0),
    (new.id, 'offline_perangkat', 5,    15,   '{}',              0,  0, 0)
  on conflict (coop_id, parameter) do nothing;
  return new;
end $$;

create trigger coops_ambang_awal after insert on public.coops
  for each row execute function public.buat_ambang_awal();

-- ---------------------------------------------------------------------
-- Grafik: bacaan dikelompokkan per N menit (Modul B, rentang hari ini / 7 hari)
-- security invoker → tetap tunduk pada RLS pemanggil
-- ---------------------------------------------------------------------
create or replace function public.bacaan_per_ember(
  p_coop uuid, p_dari timestamptz, p_sampai timestamptz, p_menit integer
)
returns table (
  waktu timestamptz, suhu numeric, suhu_tanah numeric, kelembaban numeric, gas numeric, jumlah integer
)
language sql stable security invoker set search_path = public as $$
  select
    to_timestamp(floor(extract(epoch from r.dibaca_pada) / (p_menit * 60)) * (p_menit * 60)) as waktu,
    round(avg(r.suhu_c), 2), round(avg(r.suhu_tanah_c), 2), round(avg(r.kelembaban_pct), 2),
    round(avg(r.gas_nilai), 2), count(*)::int
  from public.sensor_readings r
  where r.coop_id = p_coop and r.dibaca_pada >= p_dari and r.dibaca_pada < p_sampai
  group by 1
  order by 1;
$$;

-- ---------------------------------------------------------------------
-- Agregasi per jam: hitung ulang N jam terakhir (menangkap data buffer yang
-- terlambat masuk). Idempoten lewat upsert.
-- ---------------------------------------------------------------------
create or replace function public.agregasi_per_jam(p_jam_ke_belakang integer default 48)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with dasar as (
    select coop_id, date_trunc('hour', dibaca_pada) as periode_mulai,
           avg(suhu_c) suhu_rata2, min(suhu_c) suhu_min, max(suhu_c) suhu_maks,
           avg(suhu_tanah_c) suhu_tanah_rata2, avg(kelembaban_pct) kelembaban_rata2,
           avg(gas_nilai) gas_rata2, max(gas_nilai) gas_maks, count(*)::int jumlah_bacaan
    from public.sensor_readings
    where dibaca_pada >= date_trunc('hour', now()) - make_interval(hours => p_jam_ke_belakang)
      and dibaca_pada < date_trunc('hour', now())
    group by 1, 2
  ), lengkap as (
    select d.*, (select count(*)::int from public.alerts a
                 where a.coop_id = d.coop_id and a.dibuat_pada >= d.periode_mulai
                   and a.dibuat_pada < d.periode_mulai + interval '1 hour') jumlah_alarm
    from dasar d
  ), up as (
    insert into public.reading_summaries (coop_id, jenis_periode, periode_mulai, suhu_rata2, suhu_min, suhu_maks,
      suhu_tanah_rata2, kelembaban_rata2, gas_rata2, gas_maks, jumlah_bacaan, jumlah_alarm, dihitung_pada)
    select coop_id, 'jam', periode_mulai, round(suhu_rata2, 2), suhu_min, suhu_maks, round(suhu_tanah_rata2, 2),
      round(kelembaban_rata2, 2), round(gas_rata2, 2), gas_maks, jumlah_bacaan, jumlah_alarm, now()
    from lengkap
    on conflict (coop_id, jenis_periode, periode_mulai) do update set
      suhu_rata2 = excluded.suhu_rata2, suhu_min = excluded.suhu_min, suhu_maks = excluded.suhu_maks,
      suhu_tanah_rata2 = excluded.suhu_tanah_rata2, kelembaban_rata2 = excluded.kelembaban_rata2,
      gas_rata2 = excluded.gas_rata2, gas_maks = excluded.gas_maks, jumlah_bacaan = excluded.jumlah_bacaan,
      jumlah_alarm = excluded.jumlah_alarm, dihitung_pada = now()
    returning 1
  )
  select count(*) into n from up;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Agregasi per hari menurut tanggal lokal kandang (default WITA).
-- Hitung ulang N hari terakhir yang sudah lewat.
-- ---------------------------------------------------------------------
create or replace function public.agregasi_per_hari(p_hari_ke_belakang integer default 3)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with dasar as (
    select r.coop_id,
           ((r.dibaca_pada at time zone c.zona_waktu)::date) as tgl,
           c.zona_waktu,
           avg(r.suhu_c) suhu_rata2, min(r.suhu_c) suhu_min, max(r.suhu_c) suhu_maks,
           avg(r.suhu_tanah_c) suhu_tanah_rata2, avg(r.kelembaban_pct) kelembaban_rata2,
           avg(r.gas_nilai) gas_rata2, max(r.gas_nilai) gas_maks, count(*)::int jumlah_bacaan
    from public.sensor_readings r join public.coops c on c.id = r.coop_id
    where r.dibaca_pada >= now() - make_interval(days => p_hari_ke_belakang + 1)
      and (r.dibaca_pada at time zone c.zona_waktu)::date < (now() at time zone c.zona_waktu)::date
    group by 1, 2, 3
  ), lengkap as (
    select d.*, (d.tgl::timestamp at time zone d.zona_waktu) as periode_mulai,
           (select count(*)::int from public.alerts a
             where a.coop_id = d.coop_id
               and a.dibuat_pada >= (d.tgl::timestamp at time zone d.zona_waktu)
               and a.dibuat_pada < ((d.tgl + 1)::timestamp at time zone d.zona_waktu)) jumlah_alarm
    from dasar d
  ), up as (
    insert into public.reading_summaries (coop_id, jenis_periode, periode_mulai, suhu_rata2, suhu_min, suhu_maks,
      suhu_tanah_rata2, kelembaban_rata2, gas_rata2, gas_maks, jumlah_bacaan, jumlah_alarm, dihitung_pada)
    select coop_id, 'hari', periode_mulai, round(suhu_rata2, 2), suhu_min, suhu_maks, round(suhu_tanah_rata2, 2),
      round(kelembaban_rata2, 2), round(gas_rata2, 2), gas_maks, jumlah_bacaan, jumlah_alarm, now()
    from lengkap
    on conflict (coop_id, jenis_periode, periode_mulai) do update set
      suhu_rata2 = excluded.suhu_rata2, suhu_min = excluded.suhu_min, suhu_maks = excluded.suhu_maks,
      suhu_tanah_rata2 = excluded.suhu_tanah_rata2, kelembaban_rata2 = excluded.kelembaban_rata2,
      gas_rata2 = excluded.gas_rata2, gas_maks = excluded.gas_maks, jumlah_bacaan = excluded.jumlah_bacaan,
      jumlah_alarm = excluded.jumlah_alarm, dihitung_pada = now()
    returning 1
  )
  select count(*) into n from up;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Retensi (PRD 7.3):
--  * data mentah > 90 hari dihapus HANYA bila ringkasan jamnya ada dan
--    jumlah_bacaan cocok; bila tidak cocok → batalkan untuk jam itu dan
--    catat peringatan di audit_logs.
--  * ringkasan per jam > 12 bulan dihapus. Ringkasan harian, alerts,
--    control_commands, production_logs TIDAK dihapus.
-- ---------------------------------------------------------------------
create or replace function public.jalankan_retensi()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  rec record;
  dihapus integer := 0;
  dibatalkan integer := 0;
  n integer;
begin
  for rec in
    select r.coop_id, date_trunc('hour', r.dibaca_pada) jam, count(*)::int jumlah_mentah
    from public.sensor_readings r
    where r.dibaca_pada < now() - interval '90 days'
    group by 1, 2
  loop
    if exists (select 1 from public.reading_summaries s
               where s.coop_id = rec.coop_id and s.jenis_periode = 'jam'
                 and s.periode_mulai = rec.jam and s.jumlah_bacaan = rec.jumlah_mentah) then
      delete from public.sensor_readings
       where coop_id = rec.coop_id and dibaca_pada >= rec.jam and dibaca_pada < rec.jam + interval '1 hour';
      get diagnostics n = row_count;
      dihapus := dihapus + n;
    else
      dibatalkan := dibatalkan + 1;
      insert into public.audit_logs (aksi, target_tabel, target_id, detail)
      values ('retensi_dibatalkan', 'sensor_readings', rec.coop_id::text,
              jsonb_build_object('jam', rec.jam, 'jumlah_mentah', rec.jumlah_mentah,
                                 'alasan', 'ringkasan jam tidak ada atau jumlah_bacaan tidak cocok'));
    end if;
  end loop;

  delete from public.reading_summaries
   where jenis_periode = 'jam' and periode_mulai < now() - interval '12 months';

  return jsonb_build_object('baris_mentah_dihapus', dihapus, 'jam_dibatalkan', dibatalkan);
end $$;

revoke execute on function public.agregasi_per_jam(integer) from public, anon, authenticated;
revoke execute on function public.agregasi_per_hari(integer) from public, anon, authenticated;
revoke execute on function public.jalankan_retensi() from public, anon, authenticated;

