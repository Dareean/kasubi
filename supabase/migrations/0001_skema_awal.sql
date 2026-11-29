-- =====================================================================
-- Web Kasubi — Skema database awal
-- Acuan: PRD Bab 7 + keputusan klarifikasi 13 Nov 2026 (Q5–Q23)
-- Semua waktu disimpan dalam UTC (timestamptz); tampilan memakai WITA.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- ENUM
-- ---------------------------------------------------------------------
create type public.user_role as enum ('admin', 'peternak', 'viewer');
create type public.peran_kandang as enum ('pengelola', 'pencatat', 'pemantau');
create type public.coop_status as enum ('prototipe', 'pilot', 'aktif', 'nonaktif');
create type public.device_jenis as enum ('esp32');
create type public.aktuator_jenis as enum ('kipas', 'exhaust', 'pompa');
create type public.aktuator_mode as enum ('otomatis', 'manual');
-- Q8: perintah ganti mode ditambahkan ke payload perintah
create type public.perintah_jenis as enum ('nyala', 'mati', 'mode_otomatis', 'mode_manual');
-- 'sinkronisasi' = kiriman ulang mode & status terakhir setelah perangkat online kembali (Q8)
create type public.perintah_sumber as enum ('manual', 'otomatis', 'sinkronisasi');
create type public.perintah_status as enum ('menunggu', 'terkirim', 'dikonfirmasi', 'gagal');
create type public.parameter_pantau as enum ('suhu', 'kelembaban', 'gas', 'offline_perangkat');
create type public.alert_level as enum ('waspada', 'bahaya');
create type public.periode_jenis as enum ('jam', 'hari');
create type public.hadir_status as enum ('terdaftar', 'hadir', 'tidak_hadir');
create type public.workshop_status as enum ('draf', 'buka', 'tutup', 'selesai');

-- ---------------------------------------------------------------------
-- users — profil pengguna (terhubung ke auth.users milik Supabase Auth)
-- ---------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete restrict,
  nama text not null,
  email text not null unique,
  role public.user_role not null default 'peternak',
  telegram_chat_id text,
  -- Q16: kode sekali pakai untuk penautan Telegram lewat /start
  telegram_kode_tautan text unique,
  -- Q15: admin dapat memilih menerima alarm semua kandang
  terima_alarm_semua boolean not null default false,
  -- Q17: wajib ganti kata sandi sementara saat login pertama
  wajib_ganti_password boolean not null default true,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- coops — kandang
-- ---------------------------------------------------------------------
create table public.coops (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  lokasi text,
  kapasitas_ekor integer not null check (kapasitas_ekor >= 0),
  jumlah_uji_ekor integer check (jumlah_uji_ekor >= 0),
  ukuran_kandang text,
  status public.coop_status not null default 'prototipe',
  zona_waktu text not null default 'Asia/Makassar',
  -- Q20
  tanggal_mulai_uji date,
  tanggal_selesai_uji date,
  dibuat_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- coop_members — siapa mengelola kandang apa
-- ---------------------------------------------------------------------
create table public.coop_members (
  user_id uuid not null references public.users (id) on delete restrict,
  coop_id uuid not null references public.coops (id) on delete restrict,
  peran_di_kandang public.peran_kandang not null,
  -- Q15: penerima alarm dicentang per anggota per kandang (diatur admin)
  terima_alarm boolean not null default true,
  dibuat_pada timestamptz not null default now(),
  primary key (user_id, coop_id)
);

-- ---------------------------------------------------------------------
-- devices — perangkat ESP32
-- ---------------------------------------------------------------------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  nama text not null,
  jenis public.device_jenis not null default 'esp32',
  token_hash text not null unique,
  token_aktif boolean not null default true,
  token_dibuat_pada timestamptz not null default now(),
  status_online boolean not null default false,
  terakhir_kirim_pada timestamptz,
  versi_firmware text,
  dibuat_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- sensor_readings — bacaan sensor (append-only)
-- ---------------------------------------------------------------------
create table public.sensor_readings (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices (id) on delete restrict,
  coop_id uuid not null references public.coops (id) on delete restrict,
  suhu_c numeric(5,2),
  suhu_tanah_c numeric(5,2),
  kelembaban_pct numeric(5,2),
  gas_nilai numeric,
  kipas_aktif boolean,
  pompa_aktif boolean,
  rssi_wifi integer,
  dibaca_pada timestamptz not null,
  diterima_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- actuator_states — daftar unit aktuator per kandang + status terakhir
-- Q7: jenis & jumlah unit didaftarkan admin, tidak di-hardcode
-- Q9: pompa mati otomatis setelah durasi_maks_menit
-- ---------------------------------------------------------------------
create table public.actuator_states (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  device_id uuid references public.devices (id) on delete restrict,
  jenis_aktuator public.aktuator_jenis not null,
  nomor_unit integer not null check (nomor_unit >= 1),
  nama text,
  menyala boolean not null default false,
  mode public.aktuator_mode not null default 'otomatis',
  menyala_sejak timestamptz,
  durasi_maks_menit integer check (durasi_maks_menit is null or durasi_maks_menit > 0),
  aktif boolean not null default true,
  diperbarui_pada timestamptz not null default now(),
  unique (coop_id, jenis_aktuator, nomor_unit)
);

-- ---------------------------------------------------------------------
-- control_commands — riwayat perintah (bukti audit)
-- ---------------------------------------------------------------------
create table public.control_commands (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  device_id uuid references public.devices (id) on delete restrict,
  jenis_aktuator public.aktuator_jenis not null,
  nomor_unit integer not null,
  perintah public.perintah_jenis not null,
  sumber public.perintah_sumber not null,
  oleh_user_id uuid references public.users (id) on delete restrict,
  alasan text,
  status_kirim public.perintah_status not null default 'menunggu',
  dibuat_pada timestamptz not null default now(),
  terkirim_pada timestamptz,
  dikonfirmasi_pada timestamptz,
  constraint manual_wajib_user check (sumber <> 'manual' or oleh_user_id is not null)
);

-- ---------------------------------------------------------------------
-- thresholds — ambang batas per kandang
-- Q10: durasi waspada/bahaya terpisah, aksi aktuator boleh lebih dari satu
-- Q11: histeresis_menit = berapa lama kondisi aman bertahan sebelum aktuator dimatikan
-- Untuk offline_perangkat: batas_waspada/batas_bahaya bersatuan MENIT tanpa data.
-- ---------------------------------------------------------------------
create table public.thresholds (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  parameter public.parameter_pantau not null,
  batas_waspada numeric,
  batas_bahaya numeric,
  aksi_aktuator public.aktuator_jenis[] not null default '{}',
  durasi_waspada_menit integer not null default 0 check (durasi_waspada_menit >= 0),
  durasi_bahaya_menit integer not null default 0 check (durasi_bahaya_menit >= 0),
  histeresis_menit integer not null default 5 check (histeresis_menit >= 0),
  aktif boolean not null default true,
  diperbarui_oleh uuid references public.users (id) on delete restrict,
  diperbarui_pada timestamptz not null default now(),
  unique (coop_id, parameter)
);

-- ---------------------------------------------------------------------
-- alerts — kejadian alarm
-- ---------------------------------------------------------------------
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  device_id uuid references public.devices (id) on delete restrict,
  parameter public.parameter_pantau not null,
  level public.alert_level not null,
  nilai_saat_kejadian numeric,
  ambang_dilewati numeric,
  pesan text not null,
  telegram_terkirim boolean not null default false,
  terkirim_pada timestamptz,
  terakhir_dikirim_ulang_pada timestamptz,
  selesai_pada timestamptz,
  dibuat_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- threshold_states — memori mesin ambang (tidak ada di PRD; dibutuhkan
-- untuk menghitung durasi minimum & histeresis antar-bacaan)
-- ---------------------------------------------------------------------
create table public.threshold_states (
  coop_id uuid not null references public.coops (id) on delete restrict,
  parameter public.parameter_pantau not null,
  waspada_sejak timestamptz,
  bahaya_sejak timestamptz,
  aman_sejak timestamptz,
  aksi_aktif boolean not null default false,
  alert_aktif_id uuid references public.alerts (id) on delete set null,
  terakhir_dibaca_pada timestamptz,
  primary key (coop_id, parameter)
);

-- ---------------------------------------------------------------------
-- production_logs — catatan produksi harian
-- Q19: tambah diperbarui_pada / diperbarui_oleh
-- ---------------------------------------------------------------------
create table public.production_logs (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  tanggal date not null,
  telur_butir integer not null check (telur_butir >= 0),
  telur_rusak_butir integer check (telur_rusak_butir >= 0),
  pakan_gram integer check (pakan_gram >= 0),
  ayam_sakit_ekor integer not null default 0 check (ayam_sakit_ekor >= 0),
  ayam_mati_ekor integer not null default 0 check (ayam_mati_ekor >= 0),
  catatan text,
  diisi_oleh uuid not null references public.users (id) on delete restrict,
  dibuat_pada timestamptz not null default now(),
  diperbarui_oleh uuid references public.users (id) on delete restrict,
  diperbarui_pada timestamptz not null default now(),
  unique (coop_id, tanggal)
);

-- ---------------------------------------------------------------------
-- reading_summaries — ringkasan per jam dan per hari
-- ---------------------------------------------------------------------
create table public.reading_summaries (
  id bigint generated always as identity primary key,
  coop_id uuid not null references public.coops (id) on delete restrict,
  jenis_periode public.periode_jenis not null,
  periode_mulai timestamptz not null,
  suhu_rata2 numeric,
  suhu_min numeric,
  suhu_maks numeric,
  suhu_tanah_rata2 numeric,
  kelembaban_rata2 numeric,
  gas_rata2 numeric,
  gas_maks numeric,
  jumlah_bacaan integer not null,
  jumlah_alarm integer not null default 0,
  dihitung_pada timestamptz not null default now(),
  unique (coop_id, jenis_periode, periode_mulai)
);

-- ---------------------------------------------------------------------
-- workshops — Q23
-- ---------------------------------------------------------------------
create table public.workshops (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  deskripsi text,
  jadwal_mulai timestamptz,
  jadwal_selesai timestamptz,
  lokasi text,
  kuota integer check (kuota is null or kuota > 0),
  status public.workshop_status not null default 'draf',
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);

create table public.workshop_registrations (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete restrict,
  nama text not null,
  kontak_wa text not null,
  asal text,
  sudah_beternak boolean,
  jumlah_ayam_dimiliki integer check (jumlah_ayam_dimiliki >= 0),
  status_hadir public.hadir_status not null default 'terdaftar',
  terdaftar_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- audit_logs — Q18
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  pelaku_user_id uuid references public.users (id) on delete restrict,
  aksi text not null,
  target_tabel text,
  target_id text,
  detail jsonb,
  dibuat_pada timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- INDEKS (PRD 7.2)
-- ---------------------------------------------------------------------
create index sensor_readings_coop_waktu on public.sensor_readings (coop_id, dibaca_pada desc);
create index sensor_readings_device_waktu on public.sensor_readings (device_id, dibaca_pada desc);
create index alerts_coop_waktu on public.alerts (coop_id, dibuat_pada desc);
create index alerts_aktif on public.alerts (coop_id) where selesai_pada is null;
create index control_commands_coop_waktu on public.control_commands (coop_id, dibuat_pada desc);
create index control_commands_pending on public.control_commands (device_id, dibuat_pada) where status_kirim in ('menunggu', 'terkirim');
create index reading_summaries_coop on public.reading_summaries (coop_id, jenis_periode, periode_mulai desc);
create index coop_members_coop on public.coop_members (coop_id);
create index workshop_reg_workshop on public.workshop_registrations (workshop_id);
create index audit_logs_waktu on public.audit_logs (dibuat_pada desc);

-- =====================================================================
-- FUNGSI BANTU HAK AKSES (security definer agar tidak rekursif di RLS)
-- =====================================================================
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin' and aktif);
$$;

-- Boleh melihat kandang: admin, atau anggota aktif kandang itu
create or replace function public.boleh_lihat(p_coop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.coop_members m join public.users u on u.id = m.user_id
    where m.user_id = auth.uid() and m.coop_id = p_coop and u.aktif
  );
$$;

-- Boleh kontrol aktuator: admin, atau pengelola (role global bukan viewer — Q14)
create or replace function public.boleh_kontrol(p_coop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.coop_members m join public.users u on u.id = m.user_id
    where m.user_id = auth.uid() and m.coop_id = p_coop and u.aktif
      and u.role <> 'viewer' and m.peran_di_kandang = 'pengelola'
  );
$$;

-- Boleh mengisi log produksi: admin, atau pengelola/pencatat (bukan viewer — Q14)
create or replace function public.boleh_catat(p_coop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.coop_members m join public.users u on u.id = m.user_id
    where m.user_id = auth.uid() and m.coop_id = p_coop and u.aktif
      and u.role <> 'viewer' and m.peran_di_kandang in ('pengelola', 'pencatat')
  );
$$;

-- Tanggal lokal hari ini untuk sebuah kandang
create or replace function public.tanggal_lokal(p_coop uuid)
returns date language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select zona_waktu from public.coops where id = p_coop), 'Asia/Makassar'))::date;
$$;

-- =====================================================================
-- ROW LEVEL SECURITY
-- Penulisan oleh perangkat, mesin ambang, dan cron memakai service role
-- (melewati RLS) dan hanya berjalan di server.
-- =====================================================================
alter table public.users enable row level security;
alter table public.coops enable row level security;
alter table public.coop_members enable row level security;
alter table public.devices enable row level security;
alter table public.sensor_readings enable row level security;
alter table public.actuator_states enable row level security;
alter table public.control_commands enable row level security;
alter table public.thresholds enable row level security;
alter table public.alerts enable row level security;
alter table public.threshold_states enable row level security;
alter table public.production_logs enable row level security;
alter table public.reading_summaries enable row level security;
alter table public.workshops enable row level security;
alter table public.workshop_registrations enable row level security;
alter table public.audit_logs enable row level security;

-- users: diri sendiri, admin, atau rekan satu kandang (untuk menampilkan nama pelaku)
create policy users_select on public.users for select to authenticated using (
  id = auth.uid() or public.is_admin() or exists (
    select 1 from public.coop_members a join public.coop_members b on a.coop_id = b.coop_id
    where a.user_id = auth.uid() and b.user_id = users.id
  )
);
create policy users_admin_all on public.users for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- coops
create policy coops_select on public.coops for select to authenticated using (public.boleh_lihat(id));
create policy coops_admin on public.coops for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- coop_members
create policy members_select on public.coop_members for select to authenticated
  using (user_id = auth.uid() or public.boleh_lihat(coop_id));
create policy members_admin on public.coop_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- devices (kolom token_hash tidak dapat dibaca klien — lihat GRANT di bawah)
create policy devices_select on public.devices for select to authenticated using (public.boleh_lihat(coop_id));

-- data pemantauan: baca saja untuk yang berhak
create policy readings_select on public.sensor_readings for select to authenticated using (public.boleh_lihat(coop_id));
create policy actuators_select on public.actuator_states for select to authenticated using (public.boleh_lihat(coop_id));
create policy alerts_select on public.alerts for select to authenticated using (public.boleh_lihat(coop_id));
create policy summaries_select on public.reading_summaries for select to authenticated using (public.boleh_lihat(coop_id));
create policy tstates_select on public.threshold_states for select to authenticated using (public.boleh_lihat(coop_id));
create policy thresholds_select on public.thresholds for select to authenticated using (public.boleh_lihat(coop_id));

-- control_commands: lihat bila berhak; buat perintah manual hanya pengelola/admin atas nama dirinya
create policy commands_select on public.control_commands for select to authenticated using (public.boleh_lihat(coop_id));
create policy commands_insert on public.control_commands for insert to authenticated with check (
  public.boleh_kontrol(coop_id) and sumber = 'manual' and oleh_user_id = auth.uid() and status_kirim = 'menunggu'
);

-- production_logs: Q19 — non-admin maksimal 7 hari ke belakang, tidak boleh tanggal masa depan
create policy prod_select on public.production_logs for select to authenticated using (public.boleh_lihat(coop_id));
create policy prod_insert on public.production_logs for insert to authenticated with check (
  public.boleh_catat(coop_id) and diisi_oleh = auth.uid()
  and tanggal <= public.tanggal_lokal(coop_id)
  and (public.is_admin() or tanggal >= public.tanggal_lokal(coop_id) - 7)
);
create policy prod_update on public.production_logs for update to authenticated
  using (public.boleh_catat(coop_id) and (public.is_admin() or tanggal >= public.tanggal_lokal(coop_id) - 7))
  with check (
    public.boleh_catat(coop_id) and diperbarui_oleh = auth.uid()
    and tanggal <= public.tanggal_lokal(coop_id)
    and (public.is_admin() or tanggal >= public.tanggal_lokal(coop_id) - 7)
  );

-- workshops: publik hanya melihat yang tidak draf
create policy workshops_public on public.workshops for select to anon, authenticated using (status <> 'draf' or public.is_admin());
create policy workshops_admin on public.workshops for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- workshop_registrations: hanya admin yang dapat membaca/mengubah.
-- Pendaftaran publik masuk lewat route server (honeypot + rate limit) memakai service role.
create policy wreg_admin on public.workshop_registrations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- audit_logs: hanya admin yang membaca; penulisan dari server (service role)
create policy audit_admin_select on public.audit_logs for select to authenticated using (public.is_admin());

-- Kolom rahasia perangkat: token_hash tidak boleh dibaca klien
revoke select on public.devices from anon, authenticated;
grant select (id, coop_id, nama, jenis, token_aktif, token_dibuat_pada, status_online,
              terakhir_kirim_pada, versi_firmware, dibuat_pada) on public.devices to authenticated;

-- Kode tautan Telegram tidak boleh dibaca pengguna lain
revoke select on public.users from anon, authenticated;
grant select (id, nama, email, role, telegram_chat_id, terima_alarm_semua,
              wajib_ganti_password, aktif, dibuat_pada) on public.users to authenticated;
grant insert, update, delete on public.users to authenticated;

-- =====================================================================
-- REALTIME (Modul A — data tampil tanpa refresh)
-- =====================================================================
alter publication supabase_realtime add table public.sensor_readings;
alter publication supabase_realtime add table public.actuator_states;
alter publication supabase_realtime add table public.alerts;
alter publication supabase_realtime add table public.devices;
alter publication supabase_realtime add table public.control_commands;
