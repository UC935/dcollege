/* =====================================================================================
   KONFIGURASI SISWA — silakan edit bagian ini sendiri
   =====================================================================================

   1) PROGRAM_BY_KELAS: program apa saja yang muncul di dropdown "Program" untuk tiap
      Tingkat Kelas. Nama kelas harus persis sama dengan isi KELAS di lib/constants.js
      ('5 SD', '6 SD', '7 SMP', '8 SMP', '9 SMP', '10 SMA', '11 SMA', '12 SMA', 'ALUMNI').
      - Tingkat Kelas yang TIDAK ditulis di sini (atau belum dipilih) → semua program (OPT.program) tampil.
      - Pilihan "LAINNYA" selalu ditambahkan otomatis di akhir.
      - Untuk menambah program baru: tulis namanya di array kelas yang sesuai.

   2) TEST_BY_KELAS: jenis tes apa saja yang boleh dipilih untuk "Rencana tes" tiap Tingkat Kelas.
      Isinya adalah KUNCI dari TEST. Tingkat Kelas yang tidak ditulis di sini → bagian
      "Rencana tes" disembunyikan. Satu siswa boleh punya lebih dari satu rencana tes.
      Untuk jenis tes baru: tambahkan dulu di TEST ('KUNCI': ['Label', [daftar tujuan]]), lalu daftarkan di sini.
===================================================================================== */

export const PAGE = 50;

export const OPT = {
  jk: ['Laki-laki', 'Perempuan'],
  agama: ['Islam', 'Kristen Protestan', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya'],
  edu: ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'],
  program: ['ELITE', 'ELITE PLUS', 'EXECUTIVE', 'EXECUTIVE PLUS', 'SKD', 'SKD PLUS', 'UTBK-SNBT', 'UTBK-SNBT PLUS', "11 EXEL'S", '11 SMA', '11 SMA PLUS', '10 SMA', '10 SMA PLUS', '9 TSF', '9 TSF PLUS', '8 SMP', '7 SMP', '7 SMP PLUS', '6 SD', '6 SD PLUS', '5 SD', '5 SD PLUS', 'PRIVAT/GRUP PRIVAT', 'JASMANI', 'RENANG', 'INT. SKD', 'LAINNYA'],
};

export const TEST = {
  // key: [label, targets]
  'TNI-POLRI': ['Tes masuk TNI-POLRI', ['AKPOL', 'AKMIL', 'S1 UNHAN', 'BINTARA POLRI', 'BINTARA TNI', 'D3 UNHAN', 'KOWAD']],
  KEDINASAN: ['Tes masuk sekolah kedinasan', ['IPDN', 'STAN', 'STIS', 'STMKG', 'STTD', 'STSN', 'STIP', 'POLTEKPIN', 'POLTEKIMIPAS', 'STPN', 'STIN', 'SSN', 'POLTEKPEL', 'POLTEKBANG', 'CPNS', 'BUMN', 'LAINNYA']],
  PTN: ['Tes masuk perguruan tinggi negeri', null],
  SMP_FAVORIT: ['Tes masuk SMP favorit', ['LAINNYA']], // tambahkan nama SMP favorit ke array ini bila perlu
  SMA_FAVORIT: ['Tes masuk SMA favorit', ['SMA TN', 'SMA KRIDA', 'MAN IC', 'SMA PRADITA', 'SMA KEMALA', 'SMAN TT', 'LAINNYA']],
};

const UMUM = ['PRIVAT/GRUP PRIVAT', 'JASMANI', 'RENANG']; // program yang tersedia di semua tingkat
const SKD_UTBK = ['ELITE', 'ELITE PLUS', 'EXECUTIVE', 'EXECUTIVE PLUS', 'SKD', 'SKD PLUS', 'UTBK-SNBT', 'UTBK-SNBT PLUS', 'INT. SKD'];

export const PROGRAM_BY_KELAS = {
  '5 SD': ['5 SD', '5 SD PLUS', ...UMUM],
  '6 SD': ['6 SD', '6 SD PLUS', ...UMUM],
  '7 SMP': ['7 SMP', '7 SMP PLUS', ...UMUM],
  '8 SMP': ['8 SMP', ...UMUM],
  '9 SMP': ['9 TSF', '9 TSF PLUS', ...UMUM],
  '10 SMA': ['10 SMA', '10 SMA PLUS', ...UMUM],
  '11 SMA': ["11 EXEL'S", '11 SMA', '11 SMA PLUS', ...UMUM],
  '12 SMA': [...SKD_UTBK, ...UMUM],
  ALUMNI: [...SKD_UTBK, ...UMUM],
};

export const TEST_BY_KELAS = {
  '6 SD': ['SMP_FAVORIT'],
  '9 SMP': ['SMA_FAVORIT'],
  '12 SMA': ['TNI-POLRI', 'KEDINASAN', 'PTN'],
  ALUMNI: ['TNI-POLRI', 'KEDINASAN', 'PTN'],
};
/* ===================================================================================== */

export const FEES = [['pendaftaran', 'Pendaftaran'], ['bimbel', 'Bimbel'], ['jasmani', 'Jasmani'], ['lainnya', 'Lainnya']];

export const TEXT = ['nama_lengkap', 'no_registrasi', 'nama_kelas', 'nama_panggilan', 'jenis_kelamin', 'agama', 'tempat_lahir', 'alamat_siswa', 'asal_sekolah', 'rekomendasi', 'nama_ayah', 'pekerjaan_ayah', 'pendidikan_terakhir_ayah', 'nama_ibu', 'pekerjaan_ibu', 'pendidikan_terakhir_ibu', 'alamat_orangtua', 'keterangan_program_bimbel'];

export const XCOLS = [['no_registrasi', 'No. registrasi'], ['nama_lengkap', 'Nama lengkap'], ['nama_panggilan', 'Nama panggilan'], ['jenis_kelamin', 'Jenis kelamin'], ['agama', 'Agama'], ['tempat_lahir', 'Tempat lahir'], ['tanggal_lahir', 'Tanggal lahir'], ['tinggi_badan', 'Tinggi (cm)'], ['berat_badan', 'Berat (kg)'], ['asal_sekolah', 'Asal sekolah'], ['nomor_ponsel', 'No. ponsel pelajar'], ['instagram', 'Instagram'], ['alamat_siswa', 'Alamat pelajar'], ['rekomendasi', 'Rekomendasi'], ['nama_ayah', 'Nama ayah'], ['pekerjaan_ayah', 'Pekerjaan ayah'], ['nomor_ponsel_ayah', 'No. ponsel ayah'], ['pendidikan_terakhir_ayah', 'Pendidikan ayah'], ['nama_ibu', 'Nama ibu'], ['pekerjaan_ibu', 'Pekerjaan ibu'], ['nomor_ponsel_ibu', 'No. ponsel ibu'], ['pendidikan_terakhir_ibu', 'Pendidikan ibu'], ['alamat_orangtua', 'Alamat orang tua'], ['pilihan_program_bimbel', 'Program'], ['keterangan_program_bimbel', 'Keterangan program']];
