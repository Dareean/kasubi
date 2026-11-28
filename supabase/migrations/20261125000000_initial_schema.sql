create type public.user_role as enum ('admin', 'peternak', 'viewer');
create type public.coop_member_role as enum ('pengelola', 'pencatat', 'pemantau');
create type public.coop_status as enum ('prototipe', 'pilot', 'aktif', 'nonaktif');
create type public.device_type as enum ('esp32');
create type public.actuator_type as enum ('kipas', 'exhaust', 'pompa');
create type public.actuator_mode as enum ('otomatis', 'manual');
create type public.control_command as enum ('nyala', 'mati');
create type public.command_source as enum ('manual', 'otomatis');
create type public.command_delivery_status as enum ('menunggu', 'terkirim', 'dikonfirmasi', 'gagal');
create type public.threshold_parameter as enum ('suhu', 'kelembaban', 'gas', 'offline_perangkat');
create type public.threshold_actuator as enum ('kipas', 'exhaust', 'pompa', 'tidak_ada');
create type public.alert_parameter as enum ('suhu', 'kelembaban', 'gas', 'offline');
create type public.alert_level as enum ('waspada', 'bahaya');
create type public.summary_period as enum ('jam', 'hari');
create type public.workshop_attendance as enum ('terdaftar', 'hadir', 'tidak_hadir');

create table public.users (
  id uuid primary key references auth.users (id) on delete restrict,
  nama text not null,
  email text not null unique,
  role public.user_role not null default 'peternak',
  telegram_chat_id text,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

create table public.coops (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  lokasi text,
  kapasitas_ekor integer not null,
  jumlah_uji_ekor integer,
  ukuran_kandang text,
  status public.coop_status not null default 'prototipe',
  zona_waktu text not null default 'Asia/Makassar',
  dibuat_pada timestamptz not null default now(),
  constraint coops_kapasitas_nonnegatif check (kapasitas_ekor >= 0),
  constraint coops_jumlah_uji_nonnegatif check (jumlah_uji_ekor is null or jumlah_uji_ekor >= 0)
);

create table public.coop_members (
  user_id uuid not null references public.users (id) on delete restrict,
  coop_id uuid not null references public.coops (id) on delete restrict,
  peran_di_kandang public.coop_member_role not null,
  dibuat_pada timestamptz not null default now(),
  primary key (user_id, coop_id)
);

create table public.devices (
  id uuid primary key,
  coop_id uuid not null references public.coops (id) on delete restrict,
  nama text not null,
  jenis public.device_type not null default 'esp32',
  token_hash text not null unique,
  status_online boolean not null default false,
  terakhir_kirim_pada timestamptz,
  versi_firmware text,
  dibuat_pada timestamptz not null default now()
);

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
  dibaca_pada timestamptz not null,
  diterima_pada timestamptz not null default now()
);

create table public.actuator_states (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  jenis_aktuator public.actuator_type not null,
  nomor_unit integer not null,
  menyala boolean not null,
  mode public.actuator_mode not null default 'otomatis',
  diperbarui_pada timestamptz not null default now(),
  constraint actuator_states_unit_valid check (nomor_unit > 0),
  constraint actuator_states_unit_unique unique (coop_id, jenis_aktuator, nomor_unit)
);

create table public.control_commands (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  jenis_aktuator public.actuator_type not null,
  nomor_unit integer not null,
  perintah public.control_command not null,
  sumber public.command_source not null,
  oleh_user_id uuid references public.users (id) on delete restrict,
  alasan text,
  status_kirim public.command_delivery_status not null default 'menunggu',
  dibuat_pada timestamptz not null default now(),
  dikonfirmasi_pada timestamptz,
  constraint control_commands_unit_valid check (nomor_unit > 0)
);

create table public.thresholds (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  parameter public.threshold_parameter not null,
  batas_waspada numeric,
  batas_bahaya numeric,
  aksi_aktuator public.threshold_actuator,
  durasi_min_menit integer,
  aktif boolean not null default true,
  diperbarui_oleh uuid references public.users (id) on delete restrict,
  diperbarui_pada timestamptz not null default now(),
  constraint thresholds_duration_nonnegatif check (durasi_min_menit is null or durasi_min_menit >= 0),
  constraint thresholds_coop_parameter_unique unique (coop_id, parameter)
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  parameter public.alert_parameter not null,
  level public.alert_level not null,
  nilai_saat_kejadian numeric,
  pesan text not null,
  telegram_terkirim boolean not null default false,
  terkirim_pada timestamptz,
  selesai_pada timestamptz,
  dibuat_pada timestamptz not null default now()
);

create table public.production_logs (
  id uuid primary key default gen_random_uuid(),
  coop_id uuid not null references public.coops (id) on delete restrict,
  tanggal date not null,
  telur_butir integer not null,
  telur_rusak_butir integer,
  pakan_gram integer,
  ayam_sakit_ekor integer not null,
  ayam_mati_ekor integer not null,
  catatan text,
  diisi_oleh uuid not null references public.users (id) on delete restrict,
  dibuat_pada timestamptz not null default now(),
  constraint production_logs_coop_tanggal_unique unique (coop_id, tanggal),
  constraint production_logs_nonnegatif check (
    telur_butir >= 0 and
    (telur_rusak_butir is null or telur_rusak_butir >= 0) and
    (pakan_gram is null or pakan_gram >= 0) and
    ayam_sakit_ekor >= 0 and
    ayam_mati_ekor >= 0
  )
);

create table public.reading_summaries (
  id bigint generated always as identity primary key,
  coop_id uuid not null references public.coops (id) on delete restrict,
  jenis_periode public.summary_period not null,
  periode_mulai timestamptz not null,
  suhu_rata2 numeric,
  suhu_min numeric,
  suhu_maks numeric,
  kelembaban_rata2 numeric,
  gas_rata2 numeric,
  gas_maks numeric,
  jumlah_bacaan integer not null,
  jumlah_alarm integer not null,
  constraint reading_summaries_counts_nonnegatif check (jumlah_bacaan >= 0 and jumlah_alarm >= 0),
  constraint reading_summaries_period_unique unique (coop_id, jenis_periode, periode_mulai)
);

create table public.workshop_registrations (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  kontak_wa text not null,
  asal text,
  sudah_beternak boolean,
  jumlah_ayam_dimiliki integer,
  status_hadir public.workshop_attendance not null default 'terdaftar',
  terdaftar_pada timestamptz not null default now(),
  constraint workshop_chickens_nonnegatif check (jumlah_ayam_dimiliki is null or jumlah_ayam_dimiliki >= 0)
);

create index sensor_readings_coop_dibaca_idx on public.sensor_readings (coop_id, dibaca_pada desc);
create index sensor_readings_device_dibaca_idx on public.sensor_readings (device_id, dibaca_pada desc);
create index alerts_coop_dibuat_idx on public.alerts (coop_id, dibuat_pada desc);
create index production_logs_coop_tanggal_idx on public.production_logs (coop_id, tanggal desc);
create index coop_members_coop_idx on public.coop_members (coop_id);
create index control_commands_coop_dibuat_idx on public.control_commands (coop_id, dibuat_pada desc);
create index thresholds_coop_idx on public.thresholds (coop_id);
create index reading_summaries_coop_periode_idx on public.reading_summaries (coop_id, periode_mulai desc);

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where id = (select auth.uid())
      and aktif
      and role = 'admin'
  );
$$;

create function public.has_coop_access(target_coop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1
    from public.coop_members cm
    join public.users u on u.id = cm.user_id
    where cm.coop_id = target_coop_id
      and cm.user_id = (select auth.uid())
      and u.aktif
  );
$$;

create function public.can_record_production(target_coop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.coop_members cm
    join public.users u on u.id = cm.user_id
    where cm.coop_id = target_coop_id
      and cm.user_id = (select auth.uid())
      and u.aktif
      and cm.peran_di_kandang in ('pengelola', 'pencatat')
  ) or public.is_admin();
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.has_coop_access(uuid) from public, anon;
revoke all on function public.can_record_production(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.has_coop_access(uuid) to authenticated;
grant execute on function public.can_record_production(uuid) to authenticated;

create function public.ingest_sensor_reading(
  p_device_id uuid,
  p_token_hash text,
  p_suhu_c numeric,
  p_kelembaban_pct numeric,
  p_suhu_tanah_c numeric,
  p_gas_nilai numeric,
  p_kipas_aktif boolean,
  p_pompa_aktif boolean,
  p_dibaca_pada timestamptz,
  p_expected_coop_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_coop_id uuid;
begin
  select coop_id into target_coop_id
  from public.devices
  where id = p_device_id
    and token_hash = p_token_hash;

  if target_coop_id is null or
     (p_expected_coop_id is not null and target_coop_id <> p_expected_coop_id) then
    raise exception using errcode = '28000', message = 'Device authentication failed';
  end if;

  insert into public.sensor_readings (
    device_id, coop_id, suhu_c, kelembaban_pct, suhu_tanah_c, gas_nilai,
    kipas_aktif, pompa_aktif, dibaca_pada
  ) values (
    p_device_id, target_coop_id, p_suhu_c, p_kelembaban_pct, p_suhu_tanah_c, p_gas_nilai,
    p_kipas_aktif, p_pompa_aktif, p_dibaca_pada
  );

  update public.devices
  set status_online = true, terakhir_kirim_pada = now()
  where id = p_device_id;

  if p_kipas_aktif is not null then
    insert into public.actuator_states (coop_id, jenis_aktuator, nomor_unit, menyala, mode)
    values (target_coop_id, 'kipas', 1, p_kipas_aktif, 'otomatis')
    on conflict (coop_id, jenis_aktuator, nomor_unit)
    do update set menyala = excluded.menyala, diperbarui_pada = now();
  end if;

  if p_pompa_aktif is not null then
    insert into public.actuator_states (coop_id, jenis_aktuator, nomor_unit, menyala, mode)
    values (target_coop_id, 'pompa', 1, p_pompa_aktif, 'otomatis')
    on conflict (coop_id, jenis_aktuator, nomor_unit)
    do update set menyala = excluded.menyala, diperbarui_pada = now();
  end if;

  return target_coop_id;
end;
$$;

create function public.dashboard_temperature_points(p_device_id uuid, p_start timestamptz)
returns table (dibaca_pada timestamptz, suhu_c numeric)
language sql
stable
set search_path = public
as $$
  select date_bin(interval '5 minutes', r.dibaca_pada, p_start), avg(r.suhu_c)
  from public.sensor_readings r
  where r.device_id = p_device_id
    and r.dibaca_pada >= p_start
    and r.dibaca_pada < p_start + interval '1 day'
    and r.suhu_c is not null
  group by 1
  order by 1;
$$;

revoke all on function public.ingest_sensor_reading(uuid, text, numeric, numeric, numeric, numeric, boolean, boolean, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.ingest_sensor_reading(uuid, text, numeric, numeric, numeric, numeric, boolean, boolean, timestamptz, uuid) to service_role;
revoke all on function public.dashboard_temperature_points(uuid, timestamptz) from public, anon;
grant execute on function public.dashboard_temperature_points(uuid, timestamptz) to authenticated;

alter table public.users enable row level security;
alter table public.coop_members enable row level security;
alter table public.coops enable row level security;
alter table public.devices enable row level security;
alter table public.sensor_readings enable row level security;
alter table public.actuator_states enable row level security;
alter table public.control_commands enable row level security;
alter table public.thresholds enable row level security;
alter table public.alerts enable row level security;
alter table public.production_logs enable row level security;
alter table public.reading_summaries enable row level security;
alter table public.workshop_registrations enable row level security;

revoke select on public.devices from anon, authenticated;
grant select (
  id, coop_id, nama, jenis, status_online, terakhir_kirim_pada, versi_firmware, dibuat_pada
) on public.devices to authenticated;

create policy "users_select_self_or_admin" on public.users
  for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy "users_admin_manage" on public.users
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "coop_members_select_own_or_admin" on public.coop_members
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "coop_members_admin_manage" on public.coop_members
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "coops_select_member_or_admin" on public.coops
  for select to authenticated using ((select public.has_coop_access(id)));
create policy "coops_admin_manage" on public.coops
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "devices_select_member_or_admin" on public.devices
  for select to authenticated using ((select public.has_coop_access(coop_id)));
create policy "devices_admin_manage" on public.devices
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "sensor_readings_select_member_or_admin" on public.sensor_readings
  for select to authenticated using ((select public.has_coop_access(coop_id)));

create policy "actuator_states_select_member_or_admin" on public.actuator_states
  for select to authenticated using ((select public.has_coop_access(coop_id)));

create policy "control_commands_select_member_or_admin" on public.control_commands
  for select to authenticated using ((select public.has_coop_access(coop_id)));
create policy "control_commands_admin_manage" on public.control_commands
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "thresholds_select_member_or_admin" on public.thresholds
  for select to authenticated using ((select public.has_coop_access(coop_id)));
create policy "thresholds_admin_manage" on public.thresholds
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "alerts_select_member_or_admin" on public.alerts
  for select to authenticated using ((select public.has_coop_access(coop_id)));

create policy "production_logs_select_member_or_admin" on public.production_logs
  for select to authenticated using ((select public.has_coop_access(coop_id)));
create policy "production_logs_insert_writer" on public.production_logs
  for insert to authenticated with check (
    diisi_oleh = (select auth.uid())
    and (select public.can_record_production(coop_id))
  );
create policy "production_logs_update_writer" on public.production_logs
  for update to authenticated using ((select public.can_record_production(coop_id)))
  with check ((select public.can_record_production(coop_id)));
create policy "production_logs_admin_delete" on public.production_logs
  for delete to authenticated using ((select public.is_admin()));

create policy "reading_summaries_select_member_or_admin" on public.reading_summaries
  for select to authenticated using ((select public.has_coop_access(coop_id)));

create policy "workshop_registrations_admin_manage" on public.workshop_registrations
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
