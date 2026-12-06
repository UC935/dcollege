import { createClient } from '@supabase/supabase-js';

/* Konfigurasi dibaca dari environment variable (lihat .env.example).
   Nilai cadangan di bawah = isi js/config.js versi lama, supaya deploy pertama langsung jalan.
   Kunci anon memang publik; yang melindungi data adalah RLS (supabase/security.sql).
   Setelah env var di Vercel terisi, kedua nilai cadangan ini boleh dihapus. */
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zmvnjtxdmgjvvortnejj.supabase.co';
const KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inptdm5qdHhkbWdqdnZvcnRuZWpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NDM3NDIsImV4cCI6MjEwNDUxOTc0Mn0.C2qA_PTz3_3_DGT_d8IrzsEgSG5NVUlw2rQMj2D2y70';

export const db = createClient(URL, KEY);

/* Ambil semua baris per 1000 (batas bawaan Supabase) agar data tidak terpotong diam-diam */
export async function fetchAll(make, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await make().range(from, from + size - 1);
    if (error) return { data: null, error };
    out.push(...data);
    if (data.length < size) return { data: out, error: null };
  }
}
