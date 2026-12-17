/* Ekspor & impor Excel halaman Pelajar (port dari siswa-excel.js).
   Pustaka SheetJS dimuat HANYA saat dibutuhkan (Unduh, Impor, Template) lewat import() dinamis,
   sehingga tidak membebani bundel halaman lain. */
import { KELAS } from '@/lib/constants';
import { digits, fmtDate, kelasOf, norm, num, tel } from '@/utils/format';
import { FEES, OPT, TEXT, XCOLS } from '@/lib/student-config';
import { insta, plansOf, planText } from '@/utils/student-helpers';
import { toast } from '@/services/ui-events';

let cached = null;
export async function loadXLSX() {
  if (cached) return cached;
  try {
    const mod = await import('xlsx');
    cached = mod.default ?? mod;
    return cached;
  } catch {
    toast('Pustaka Excel gagal dimuat. Periksa koneksi internet.', 'err');
    return null;
  }
}

/* ---------- Ekspor ---------- */
export async function exportXlsx(rows) {
  if (!rows.length) return toast('Tidak ada data untuk diunduh', 'err');
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const data = rows.map(s => {
    const o = {};
    const fee = s.rincian_biaya || {};
    XCOLS.forEach(([k, l]) => (o[l] = k.startsWith('nomor_ponsel') ? tel(s[k]) : (s[k] ?? '')));
    o['Tingkat kelas'] = kelasOf(s);
    o['Nama kelas'] = s.nama_kelas ?? '';
    o['Sudah mendapatkan fasilitas'] = s.sudah_fasilitas ? 'Ya' : 'Tidak';
    o['Rencana tes'] = plansOf(s).map(planText).join(' | ');
    FEES.forEach(([k, l]) => (o['Biaya ' + l.toLowerCase()] = fee[k]?.jumlah ?? 0));
    o['Total biaya'] = fee.total ?? 0;
    o['Tanggal pendaftaran'] = fmtDate(s.tanggal_pendaftaran, true);
    return o;
  });
  const sheet = XLSX.utils.json_to_sheet(data);
  const book = XLSX.utils.book_new();
  sheet['!cols'] = Object.keys(data[0]).map(() => ({ wch: 20 }));
  XLSX.utils.book_append_sheet(book, sheet, 'Data Pelajar');
  XLSX.writeFile(book, `data-pelajar-${new Date().toISOString().slice(0, 10)}.xlsx`);
  toast(`${data.length} data diunduh`);
}

export async function downloadTemplate() {
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const heads = [...XCOLS.map(x => x[1]), 'Tingkat kelas', 'Nama kelas', 'Sudah mendapatkan fasilitas', 'Biaya pendaftaran', 'Biaya bimbel', 'Biaya jasmani', 'Biaya lainnya', 'Tanggal pendaftaran'];
  const data = XLSX.utils.aoa_to_sheet([heads]);
  const help = XLSX.utils.aoa_to_sheet([
    ['Petunjuk impor'],
    ['Isi data di sheet "Data Pelajar" mulai baris 2. Hanya "Nama lengkap" yang wajib.'],
    ['No. registrasi yang sudah ada di sistem → datanya diperbarui (kolom kosong tidak menghapus data).'],
    [`Tingkat kelas: ${KELAS.join(', ')}`],
    ['Jenis kelamin: Laki-laki / Perempuan. Sudah mendapatkan fasilitas: Ya / Tidak.'],
    ['Tanggal: 2026-12-31, 31/12/2026, atau format tanggal Excel. Tanggal pendaftaran boleh memakai jam: 2026-12-31 14:30.'],
    ['Nomor ponsel: 0812-3456-7890 (awalan 62 otomatis menjadi 0).'],
    [`Program: ${OPT.program.join(', ')}. Nama lain disimpan sebagai LAINNYA.`],
  ]);
  const book = XLSX.utils.book_new();
  data['!cols'] = heads.map(() => ({ wch: 20 }));
  help['!cols'] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(book, data, 'Data Pelajar');
  XLSX.utils.book_append_sheet(book, help, 'Petunjuk');
  XLSX.writeFile(book, 'template-impor-pelajar.xlsx');
}

/* ---------- Impor ---------- */

/* Judul kolom di Excel (huruf kecil, tanpa spasi/simbol) → kolom database.
   Untuk menerima judul kolom lain, cukup tambahkan alias di sini. */
const IMP_COLS = {
  no_registrasi: ['noregistrasi', 'noreg', 'nomorregistrasi', 'nomorreg', 'registrasi'],
  nama_lengkap: ['namalengkap', 'nama', 'namasiswa'],
  nama_panggilan: ['namapanggilan', 'panggilan'],
  jenis_kelamin: ['jeniskelamin', 'jk', 'gender'],
  agama: ['agama'],
  tempat_lahir: ['tempatlahir'],
  tanggal_lahir: ['tanggallahir', 'tgllahir'],
  tinggi_badan: ['tinggicm', 'tinggi', 'tinggibadan', 'tb'],
  berat_badan: ['beratkg', 'berat', 'beratbadan', 'bb'],
  asal_sekolah: ['asalsekolah', 'sekolah'],
  nomor_ponsel: ['nomorponselsiswa', 'nohpsiswa', 'nomorponsel', 'nohp', 'nomorhp', 'hp'],
  instagram: ['instagram', 'ig'],
  alamat_siswa: ['alamatsiswa', 'alamat'],
  rekomendasi: ['rekomendasi'],
  nama_ayah: ['namaayah'], pekerjaan_ayah: ['pekerjaanayah'], nomor_ponsel_ayah: ['nohpayah', 'nomorponselayah', 'hpayah'], pendidikan_terakhir_ayah: ['pendidikanayah', 'pendidikanterakhirayah'],
  nama_ibu: ['namaibu'], pekerjaan_ibu: ['pekerjaanibu'], nomor_ponsel_ibu: ['nohpibu', 'nomorponselibu', 'hpibu'], pendidikan_terakhir_ibu: ['pendidikanibu', 'pendidikanterakhiribu'],
  alamat_orangtua: ['alamatorangtua', 'alamatortu'],
  pilihan_program_bimbel: ['program', 'pilihanprogram', 'programbimbel'],
  keterangan_program_bimbel: ['keteranganprogram', 'keteranganprogramfasilitas'],
  tingkat_kelas: ['tingkatkelas', 'tingkat', 'kelas'],
  nama_kelas: ['namakelas'],
  sudah_fasilitas: ['sudahmendapatkanfasilitas', 'sudahfasilitas', 'fasilitas'],
  tanggal_pendaftaran: ['tanggalpendaftaran', 'tglpendaftaran', 'terdaftar'],
  biaya_pendaftaran: ['biayapendaftaran'], biaya_bimbel: ['biayabimbel'], biaya_jasmani: ['biayajasmani'], biaya_lainnya: ['biayalainnya'],
};
const IMP_TEXT = ['no_registrasi', 'nama_lengkap', 'nama_panggilan', 'tempat_lahir', 'alamat_siswa', 'asal_sekolah', 'rekomendasi', 'nama_ayah', 'pekerjaan_ayah', 'nama_ibu', 'pekerjaan_ibu', 'alamat_orangtua', 'keterangan_program_bimbel', 'nama_kelas'];
const hkey = h => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const IMP_MAP = Object.fromEntries(Object.entries(IMP_COLS).flatMap(([k, a]) => a.map(x => [x, k])));

const cell = v => (v == null ? '' : String(v).trim());
const pickOf = (list, v) => list.find(x => x.toLowerCase() === v.toLowerCase());
const p2 = n => String(n).padStart(2, '0');
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const dateOk = (y, m, d, t) => {
  const x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d && t.H < 24 && t.M < 60 ? { y, m, d, H: t.H, M: t.M } : null;
};

/* Tanggal dari Excel: angka serial, 2026-12-31, 31/12/2026, "31 Des 2026 14.30" → {y,m,d,H,M} */
function whenOf(XLSX, v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') {
    const p = v > 0 && v < 2958466 && XLSX.SSF.parse_date_code(v);
    return p ? dateOk(p.y, p.m, p.d, { H: p.H, M: p.M }) : null;
  }
  const s = String(v).trim().toLowerCase();
  const tm = s.match(/(\d{1,2})[.:](\d{2})(?:[.:]\d{2})?\s*$/);
  const t = tm ? { H: +tm[1], M: +tm[2] } : { H: 0, M: 0 };
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return dateOk(+m[1], +m[2], +m[3], t);
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) return dateOk(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1], t);
  if ((m = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/))) return MON[m[2]] ? dateOk(+m[3], MON[m[2]], +m[1], t) : null;
  return null;
}

/* "10", "10 sma", "10SMA", "alumni" → salah satu isi KELAS, atau '' bila tidak dikenali */
function kelasFrom(v) {
  const s = norm(v);
  const n = parseInt(s);
  const compact = s.replace(/\s/g, '');
  if (!s) return '';
  return KELAS.find(k => k === s) || KELAS.find(k => k.replace(/\s/g, '') === compact) || (n ? KELAS.find(k => k === `${n} ${n <= 6 ? 'SD' : n <= 9 ? 'SMP' : 'SMA'}`) : '') || '';
}

/* Satu baris Excel → { rec: kolom yang terisi saja, fees, w: catatan }. Sel kosong tidak pernah menimpa data lama. */
function importRow(XLSX, r) {
  const w = [];
  const rec = {};
  const fees = {};
  const s = k => cell(r[k]);
  for (const k of IMP_TEXT) if (s(k)) rec[k] = s(k);

  const g = s('jenis_kelamin').toLowerCase();
  if (g) {
    const v = /^(l|laki|pria|m)/.test(g) ? OPT.jk[0] : /^(p|perem|wanita|f)/.test(g) ? OPT.jk[1] : '';
    v ? (rec.jenis_kelamin = v) : w.push(`Jenis kelamin "${s('jenis_kelamin')}" tidak dikenali — dikosongkan`);
  }
  if (s('agama')) {
    const a = s('agama');
    const t = a.toLowerCase();
    rec.agama = pickOf(OPT.agama, a) || (/^(kristen|protestan)/.test(t) ? 'Kristen Protestan' : /^bud/.test(t) ? 'Buddha' : /^(kong|khong)/.test(t) ? 'Konghucu' : a);
  }
  for (const p of ['ayah', 'ibu']) {
    const e = s(`pendidikan_terakhir_${p}`);
    if (e) rec[`pendidikan_terakhir_${p}`] = pickOf(OPT.edu, e) || e.toUpperCase();
  }

  for (const k of ['tinggi_badan', 'berat_badan']) {
    const raw = s(k);
    if (!raw) continue;
    const n = parseFloat(raw.replace(',', '.'));
    n > 0 ? (rec[k] = n) : w.push(`${k === 'tinggi_badan' ? 'Tinggi' : 'Berat'} "${raw}" tidak valid — dikosongkan`);
  }
  for (const k of ['tanggal_lahir', 'tanggal_pendaftaran']) {
    const raw = r[k];
    if (raw == null || raw === '') continue;
    const t = whenOf(XLSX, raw);
    if (!t) {
      w.push(`${k === 'tanggal_lahir' ? 'Tanggal lahir' : 'Tanggal pendaftaran'} "${cell(raw)}" tidak dikenali — dikosongkan`);
      continue;
    }
    rec[k] = `${t.y}-${p2(t.m)}-${p2(t.d)}` + (k === 'tanggal_pendaftaran' ? `T${p2(t.H)}:${p2(t.M)}` : '');
  }
  const phone = (k, label) => {
    const raw = s(k);
    if (!raw) return;
    let d = digits(raw);
    if (d && !d.startsWith('0')) d = '0' + d; // angka di Excel kehilangan 0 di depan
    /^08\d{8,11}$/.test(d) ? (rec[k] = k === 'nomor_ponsel' ? +d : d) : w.push(`${label} "${raw}" tidak valid — dikosongkan`);
  };
  phone('nomor_ponsel', 'Ponsel pelajar');
  phone('nomor_ponsel_ayah', 'Ponsel ayah');
  phone('nomor_ponsel_ibu', 'Ponsel ibu');
  if (s('instagram')) {
    try {
      const u = insta(s('instagram'));
      if (u) rec.instagram = u;
    } catch {
      w.push(`Instagram "${s('instagram')}" tidak valid — dikosongkan`);
    }
  }

  if (s('tingkat_kelas')) {
    const k = kelasFrom(s('tingkat_kelas'));
    k ? ((rec.tingkat_kelas = parseInt(k) || null), (rec.tingkat_kelas_label = k)) : w.push(`Tingkat kelas "${s('tingkat_kelas')}" tidak dikenali (pakai: ${KELAS.join(', ')}) — dikosongkan`);
  }
  if (s('pilihan_program_bimbel')) {
    const pr = s('pilihan_program_bimbel');
    rec.pilihan_program_bimbel = pickOf(OPT.program, pr) || (/^lainnya:/i.test(pr) ? pr : `LAINNYA: ${pr}`);
  }
  if (s('sudah_fasilitas')) rec.sudah_fasilitas = /^(ya|y|yes|true|1|sudah|v|✓|✔)/i.test(s('sudah_fasilitas'));
  for (const [k] of FEES) {
    const raw = r['biaya_' + k];
    if (raw != null && raw !== '') fees[k] = typeof raw === 'number' ? Math.round(raw) : num(raw);
  }
  return { rec, fees, w };
}

/* Workbook → { rows, ignored } | { noName: true } | null (judul kolom tidak dikenali) */
export function parseSheet(XLSX, wb) {
  const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: false });
  const hi = grid.findIndex(row => row.some(c => IMP_MAP[hkey(c)])); // baris judul = baris pertama yang berisi judul kolom dikenal
  if (hi < 0) return null;
  const cols = grid[hi].map(c => IMP_MAP[hkey(c)] || null);
  if (!cols.includes('nama_lengkap')) return { noName: true };
  const ignored = grid[hi].filter((c, i) => cell(c) && !cols[i]).map(cell);
  const rows = [];
  grid.slice(hi + 1).forEach((row, i) => {
    const r = {};
    cols.forEach((k, j) => {
      if (k && r[k] === undefined) r[k] = row[j] ?? '';
    }); // kolom kembar: yang pertama dipakai
    if (Object.values(r).some(v => cell(v))) rows.push({ rowNo: hi + i + 2, ...importRow(XLSX, r) });
  });
  return { rows, ignored };
}

/* Cocokkan baris dengan siswa yang sudah ada (berdasarkan No. Registrasi) */
export function makePlan({ rows, ignored }, all) {
  const reg = new Map(all.filter(s => cell(s.no_registrasi)).map(s => [norm(s.no_registrasi), s]));
  const seen = new Set();
  const items = [];
  const skipped = [];
  for (const x of rows) {
    const key = x.rec.no_registrasi ? norm(x.rec.no_registrasi) : '';
    if (!x.rec.nama_lengkap) {
      skipped.push(`Baris ${x.rowNo}: nama lengkap kosong — dilewati`);
      continue;
    }
    if (key && seen.has(key)) {
      skipped.push(`Baris ${x.rowNo}: No. Registrasi ${x.rec.no_registrasi} dobel di file — dilewati`);
      continue;
    }
    if (key) seen.add(key);
    items.push({ ...x, existing: key ? reg.get(key) || null : null });
  }
  return { items, skipped, ignored };
}

export const blankStudent = () => ({
  ...Object.fromEntries(TEXT.map(n => [n, ''])),
  nomor_ponsel: null,
  nomor_ponsel_ayah: null,
  nomor_ponsel_ibu: null,
  instagram: null,
  tingkat_kelas: null,
  tingkat_kelas_label: '',
  pilihan_program_bimbel: '',
  rencana_tes: null,
  sudah_fasilitas: false,
  tanggal_lahir: null,
  tinggi_badan: null,
  berat_badan: null,
});

/* biaya yang tidak ada di file tetap memakai nilai lama */
export function mergeFees(fees, old) {
  const out = {};
  const b = old?.rincian_biaya || {};
  FEES.forEach(([k]) => (out[k] = { jumlah: fees[k] ?? b[k]?.jumlah ?? 0, keterangan: b[k]?.keterangan || '' }));
  out.total = FEES.reduce((a, [k]) => a + out[k].jumlah, 0);
  return out;
}
