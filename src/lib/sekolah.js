/* Saran nama sekolah untuk kolom "Asal sekolah" (Kota Jambi & sekitarnya).

   CARA MENAMBAH: cukup tulis nama baru di salah satu array di bawah (huruf besar,
   mengikuti pola "SMAN 1 JAMBI"). Urutan tidak penting, duplikat otomatis diabaikan.

   Sumber data lengkap: https://referensi.data.kemdikbud.go.id  (Prov. Jambi → Kota Jambi
   → pilih kecamatan → unduh/salin kolom "Nama Satuan Pendidikan").

   Catatan: selain daftar ini, saran juga otomatis diambil dari nama sekolah yang sudah
   pernah diisi pada data siswa, jadi daftar akan makin lengkap seiring pemakaian. */

const seq = (prefix, from, to, suffix = ' JAMBI') =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix} ${from + i}${suffix}`);

export const SEKOLAH_JAMBI = [
  /* ---- SMA / MA / SMK Negeri ---- */
  ...seq('SMAN', 1, 12),
  'SMA TITIAN TERAS JAMBI',
  'MAN INSAN CENDEKIA JAMBI',
  ...seq('MAN', 1, 3, ' KOTA JAMBI'),
  ...seq('SMKN', 1, 6, ' KOTA JAMBI'),

  /* ---- SMA Swasta ---- */
  'SMA XAVERIUS 1 JAMBI',
  'SMA SURYA IBU JAMBI',
  'SMA EL MUNDO JAMBI',
  'SMA JAMBI IX LURAH',
  'SMA TRI SUKSES BOARDING SCHOOL JAMBI',
  'SMA INSAN MADANI BOARDING SCHOOL JAMBI',
  'SMA KARUNIA GLOBAL SCHOOL JAMBI',
  'SMA SINAR BIJAKSANA GUANG MING JAMBI',
  'SMA UNGGUL SAKTI JAMBI',

  /* ---- SMP Negeri ---- */
  ...seq('SMPN', 1, 25),

  /* ---- SMP Swasta ---- */
  'SMP XAVERIUS 1 JAMBI',
  'SMP SURYA IBU JAMBI',
  'SMP UNGGUL SAKTI JAMBI',
  'SMP TRI SUKSES BOARDING SCHOOL JAMBI',
  'SMP SINAR BIJAKSANA GUANG MING JAMBI',
  'SMP NOMENSEN JAMBI',
  'SMP NASIONAL SARIPUTRA JAMBI',
  'SMP DHARMA BHAKTI 3 JAMBI',
  'SMP PURNAMA 3 JAMBI',
  'SMP YKP PERTAMINA JAMBI',
  'SMP YPWI MUSLIMAT JAMBI',
  'SMP ATTAUFIQ JAMBI',
  'SMP KARYA MANDIRI JAMBI',
  'SMP HARAPAN BANGSA JAMBI',
  'SMP ALAM AL FATH JAMBI',
  'SMP ISLAM LIMA UTAMA JAMBI',
  'SMPIT AL-MUTHMAINNAH JAMBI',

  /* ---- SD (belum ada daftar bawaan; akan terisi dari data siswa) ---- */
];
