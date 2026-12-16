-- Run once in the Supabase SQL Editor before using Pengajar, Karyawan, or RFID enrollment.
alter table public.users
  add column if not exists student_id text,
  add column if not exists kode_pengajar text,
  add column if not exists nomor_identitas text,
  add column if not exists jenis_kelamin text,
  add column if not exists tanggal_lahir date,
  add column if not exists email text,
  add column if not exists nomor_ponsel text,
  add column if not exists alamat text,
  add column if not exists pendidikan_terakhir text,
  add column if not exists tanggal_mulai date,
  add column if not exists mata_pelajaran text[] not null default '{}',
  add column if not exists posisi text,
  add column if not exists unit_kerja text;

alter table public.users
  alter column rfid_uid drop not null;

create unique index if not exists users_rfid_uid_unique
  on public.users (upper(rfid_uid))
  where rfid_uid is not null and length(trim(rfid_uid)) > 0;

create unique index if not exists users_student_id_unique
  on public.users (student_id)
  where student_id is not null;

create unique index if not exists users_kode_pengajar_unique
  on public.users (upper(kode_pengajar))
  where kode_pengajar is not null and length(trim(kode_pengajar)) > 0;

create table if not exists public.rfid_enrollment_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  person_name text not null,
  status text not null default 'pending',
  scanned_uid text,
  created_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz
);

alter table public.rfid_enrollment_sessions
  drop constraint if exists rfid_enrollment_sessions_status_check;
alter table public.rfid_enrollment_sessions
  add constraint rfid_enrollment_sessions_status_check
  check (status in ('pending', 'scanned', 'completed', 'cancelled', 'expired'));
alter table public.rfid_enrollment_sessions
  add column if not exists scanned_uid text;

drop index if exists public.one_pending_rfid_enrollment;
drop index if exists public.rfid_enrollment_expiry;
create unique index if not exists one_active_rfid_enrollment
  on public.rfid_enrollment_sessions ((true))
  where status in ('pending', 'scanned');
create index if not exists rfid_enrollment_expiry
  on public.rfid_enrollment_sessions (expires_at)
  where status in ('pending', 'scanned');

alter table public.rfid_enrollment_sessions enable row level security;
