import { digits, num } from '@/utils/format';
import { FEES, OPT, PROGRAM_BY_KELAS, TEST, TEST_BY_KELAS, TEXT } from '@/lib/student-config';

/* rencana_tes lama berupa satu objek, yang baru berupa array → selalu dibaca sebagai array */
export function plansOf(s) {
  const r = s.rencana_tes;
  return (Array.isArray(r) ? r : r ? [r] : []).filter(p => p && p.jenis);
}
export function planText(p) {
  return [TEST[p.jenis]?.[0] || p.jenis, p.target, p.lainnya, [p.pilihan1, p.pilihan2].filter(Boolean).join(' / ')].filter(Boolean).join(' → ');
}

export const FAS = ['Sudah mendapat fasilitas', 'Belum mendapat fasilitas'];
export const fasOf = s => FAS[s.sudah_fasilitas ? 0 : 1];

export const schemaHint = err =>
  /no_registrasi|nama_kelas|sudah_fasilitas|schema cache|column/i.test(err.message)
    ? 'Kolom baru (no_registrasi / nama_kelas / sudah_fasilitas) belum ada di database. Jalankan supabase/migration.sql di Supabase SQL Editor, lalu simpan lagi. Data di form tidak hilang.'
    : err.message;

export function insta(v) {
  const u = v.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@+/, '').replace(/\/.*$/, '');
  if (u && !/^[\w.]{1,30}$/.test(u)) throw Error('Instagram hanya boleh berisi huruf, angka, titik, dan garis bawah (maks. 30 karakter).');
  return u && '@' + u;
}

export function parsePhone(raw, label) {
  const d = digits(raw);
  if (d && !/^08\d{8,11}$/.test(d)) throw Error(`${label} tidak valid. Contoh: 0812-3456-7890.`);
  return d || null;
}

/* ---- Program & rencana tes bergantung pada Tingkat Kelas ---- */
export function programList(kelas) {
  const list = [...(PROGRAM_BY_KELAS[kelas] || OPT.program)];
  if (!list.includes('LAINNYA')) list.push('LAINNYA');
  return list;
}
export const allowedTests = kelas => TEST_BY_KELAS[kelas] || [];

export const emptyPlan = () => ({ jenis: '', target: '', lainnya: '', pilihan1: '', pilihan2: '' });

/* hanya rencana yang sudah punya jenis; semua nilai di-trim */
export const cleanPlans = plans =>
  plans
    .map(p => Object.fromEntries(Object.keys(emptyPlan()).map(k => [k, String(p?.[k] ?? '').trim()])))
    .filter(p => p.jenis);

/* ---- Form → payload database ---- */
export function buildPayload(v, plans) {
  const t = n => String(v[n] ?? '').trim();
  const fees = {};
  FEES.forEach(([k]) => (fees[k] = { jumlah: num(t('biaya_' + k)), keterangan: t('ket_biaya_' + k) }));
  fees.total = FEES.reduce((a, [k]) => a + fees[k].jumlah, 0);
  const kl = t('tingkat_kelas');
  const pl = cleanPlans(plans);
  const pr = t('pilihan_program_bimbel');
  const ps = parsePhone(v.nomor_ponsel, 'Nomor ponsel pelajar');
  return {
    ...Object.fromEntries(TEXT.map(n => [n, t(n)])),
    nomor_ponsel: ps ? +ps : null,
    nomor_ponsel_ayah: parsePhone(v.nomor_ponsel_ayah, 'Nomor ponsel ayah'),
    nomor_ponsel_ibu: parsePhone(v.nomor_ponsel_ibu, 'Nomor ponsel ibu'),
    instagram: insta(t('instagram')),
    tingkat_kelas: parseInt(kl) || null,
    tingkat_kelas_label: kl,
    pilihan_program_bimbel: pr === 'LAINNYA' ? `LAINNYA: ${t('program_bimbel_lainnya')}` : pr,
    rencana_tes: pl.length ? pl : null, // array: satu siswa boleh punya beberapa rencana tes
    rincian_biaya: fees,
    sudah_fasilitas: !!v.sudah_fasilitas,
    tanggal_lahir: t('tanggal_lahir') || null,
    tanggal_pendaftaran: t('tanggal_pendaftaran') || null,
    tinggi_badan: t('tinggi_badan') ? +t('tinggi_badan') : null,
    berat_badan: t('berat_badan') ? +t('berat_badan') : null,
  };
}
