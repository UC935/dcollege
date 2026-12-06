# Deni’s College Admin

Aplikasi admin (Next.js App Router + Supabase). Dikonversi dari versi HTML/CSS/JS statis dengan tampilan dan fitur yang sama.

## Menjalankan di komputer
1. Di Supabase SQL Editor jalankan `supabase/migration.sql`, lalu `supabase/security.sql`.
2. Buat akun admin di Authentication → Users, lalu matikan pendaftaran publik.
3. `cp .env.example .env.local` dan isi URL + anon key proyek Anda.
4. `npm install` lalu `npm run dev` → buka http://localhost:3000

> Jalankan `npm install` sekali dan **commit `package-lock.json`** supaya versi dependensi terkunci.

## Deploy ke Vercel
1. Push folder ini ke GitHub.
2. Vercel → *Add New → Project* → pilih repo (framework Next.js terdeteksi otomatis).
3. *Settings → Environment Variables*: isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`, lalu Deploy.
   (Variabel `NEXT_PUBLIC_*` dibaca saat build; ubah nilainya = redeploy.)

## Struktur
```
src/app/
  layout.jsx            font, tema, toast/konfirmasi
  login/page.jsx        halaman masuk
  (app)/layout.jsx      sidebar + auth guard untuk semua halaman di dalam grup ini
  (app)/page.jsx        dashboard
  (app)/siswa/page.jsx  halaman siswa
src/components/         AppShell, Dashboard, Modal, Autocomplete, siswa/*
src/lib/
  supabase.js           klien Supabase + fetchAll
  constants.js          TABLE, KELAS, NAV (menu)
  siswa-config.js       program per kelas, rencana tes, kolom Excel (edit di sini)
  sekolah.js            saran nama sekolah
  excel.js              ekspor/impor/template Excel (SheetJS dimuat saat dibutuhkan)
supabase/               SQL migrasi + keamanan (RLS)
```

## Menambah halaman/menu
1. Buat `src/app/(app)/jadwal/page.jsx`:
   ```jsx
   export const metadata = { title: 'Jadwal' };
   export default function Page() {
     return <div className="head"><div><h1>Jadwal</h1></div></div>;
   }
   ```
2. Di `src/lib/constants.js`, beri entri `jadwal` pada `NAV` sebuah `href: '/jadwal'`. Sidebar dan kartu di dashboard muncul otomatis.

## Catatan keamanan
Anon key terlihat oleh publik; yang melindungi data adalah RLS (`supabase/security.sql`). Jangan pernah menaruh `service_role` key di repo ini. Pemeriksaan login dilakukan di sisi klien (sama seperti versi lama); akses data tetap ditegakkan oleh RLS di database.
