import { createElement } from 'react';
import type { CrudConfig } from '@/types/crud';
import { db } from '@/services/supabase';

export type Shift = {
  id: number;
  nama_shift: string;
  start_time: string;
  end_time: string;
  tolerance_minutes: number;
};

const failIfError = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export const shiftConfig: CrudConfig<Shift> = {
  title: 'Shift',
  singular: 'shift',
  searchFields: ['nama_shift', 'start_time', 'end_time'],
  searchPlaceholder: 'Cari nama shift…',
  emptyMessage: 'Belum ada shift. Tambahkan shift pertama.',
  defaults: { start_time: '07:00', end_time: '15:00', tolerance_minutes: 10 },
  fields: [
    { name: 'nama_shift', label: 'Nama shift', required: true, placeholder: 'Contoh: Pagi', full: true },
    { name: 'start_time', label: 'Jam masuk', type: 'time', required: true },
    { name: 'end_time', label: 'Jam pulang', type: 'time', required: true },
    { name: 'tolerance_minutes', label: 'Toleransi terlambat (menit)', type: 'number', required: true },
  ],
  columns: [
    { key: 'nama_shift', label: 'Nama Shift', render: row => createElement('b', null, row.nama_shift) },
    { key: 'start_time', label: 'Jam Masuk', render: row => row.start_time.slice(0, 5) },
    { key: 'end_time', label: 'Jam Pulang', render: row => row.end_time.slice(0, 5) },
    { key: 'tolerance_minutes', label: 'Toleransi', render: row => `${row.tolerance_minutes ?? 0} menit` },
  ],
  async load() {
    const { data, error } = await db.from('shifts')
      .select('id,nama_shift,start_time,end_time,tolerance_minutes')
      .order('start_time');
    failIfError(error);
    return (data || []) as Shift[];
  },
  async save(values, existing) {
    const namaShift = String(values.nama_shift || '').trim();
    const tolerance = Number(values.tolerance_minutes);
    if (!namaShift) throw new Error('Nama shift wajib diisi.');
    if (!values.start_time || !values.end_time) throw new Error('Jam masuk dan pulang wajib diisi.');
    if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 180) {
      throw new Error('Toleransi harus berupa angka 0–180 menit.');
    }
    const payload = { nama_shift: namaShift, start_time: values.start_time, end_time: values.end_time, tolerance_minutes: tolerance };
    const result = existing
      ? await db.from('shifts').update(payload).eq('id', existing.id)
      : await db.from('shifts').insert(payload);
    failIfError(result.error);
  },
  async remove(row) {
    const { error } = await db.from('shifts').delete().eq('id', row.id);
    failIfError(error);
  },
  confirmRemove: row => `Hapus shift ${row.nama_shift}? Riwayat absensi yang sudah menggunakan shift ini tetap tersimpan.`,
};
