import { KELAS } from '@/lib/constants';
import { collator, kelasOf, norm } from '@/utils/format';
import { OPT, TEST } from '@/lib/student-config';
import { FAS, fasOf, plansOf } from '@/utils/student-helpers';

/* ---- Definisi filter. Untuk menambah filter: tambahkan satu baris di FD.
   vals(s) = nilai(-nilai) milik siswa untuk filter tsb; fixed/order = urutan opsi. ---- */
export const FD = {
  kelas: { label: 'Tingkat Kelas', vals: s => [kelasOf(s)], order: () => KELAS },
  prog: { label: 'Program', vals: s => [s.pilihan_program_bimbel] },
  nk: { label: 'Nama Kelas', vals: s => [norm(s.nama_kelas)] },
  sek: { label: 'Asal Sekolah', vals: s => [norm(s.asal_sekolah)] },
  fas: { label: 'Fasilitas', vals: s => [fasOf(s)], fixed: () => FAS },
  jt: { label: 'Rencana tes', vals: s => plansOf(s).map(p => TEST[p.jenis]?.[0] || p.jenis) },
  jk: { label: 'Jenis kelamin', vals: s => [s.jenis_kelamin], fixed: () => OPT.jk },
  agama: { label: 'Agama', vals: s => [s.agama], fixed: () => OPT.agama },
  rek: { label: 'Rekomendasi', vals: s => [norm(s.rekomendasi)] },
  tgl: { label: 'Tanggal pendaftaran', date: true },
};
export const IDS = Object.keys(FD);

/* state filter: filter biasa = array nilai terpilih; filter tanggal = { from, to } */
export const emptyFilters = () => Object.fromEntries(IDS.map(id => [id, FD[id].date ? { from: '', to: '' } : []]));
export const fActive = (f, id) => (FD[id].date ? !!(f[id].from || f[id].to) : f[id].length > 0);
export const fCount = f => IDS.filter(id => fActive(f, id)).length;

export const optsOf = (d, all) =>
  d.fixed
    ? d.fixed()
    : d.order
      ? d.order().filter(k => all.some(s => d.vals(s).includes(k)))
      : [...new Set(all.flatMap(d.vals).filter(Boolean))].sort(collator.compare);

export const localDay = raw => {
  const d = new Date(raw);
  return raw && !isNaN(d) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
};

export const passes = (s, f) =>
  IDS.every(id => {
    const d = FD[id];
    if (d.date) {
      const day = localDay(s.tanggal_pendaftaran);
      return !fActive(f, id) || (day && (!f[id].from || day >= f[id].from) && (!f[id].to || day <= f[id].to));
    }
    return !f[id].length || d.vals(s).some(v => f[id].includes(v));
  });
