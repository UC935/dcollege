-- Izinkan admin yang sudah login (role "authenticated") MEMBACA data absensi di dashboard.
-- Tulis (insert/update) tetap hanya lewat API /api/attendance/tap dengan service_role.
-- Tanpa policy ini, RLS membuat query dari dashboard mengembalikan data KOSONG (bukan error).
-- Aman dijalankan berulang.

drop policy if exists "admin read users"       on public.users;
drop policy if exists "admin read shifts"      on public.shifts;
drop policy if exists "admin read attendances" on public.attendances;
drop policy if exists "admin manage users" on public.users;

create policy "admin read users"       on public.users       for select to authenticated using (true);
create policy "admin read shifts"      on public.shifts      for select to authenticated using (true);
create policy "admin read attendances" on public.attendances for select to authenticated using (true);
create policy "admin manage users" on public.users for all to authenticated using (true) with check (true);
