import { createElement } from 'react';
import type { CrudConfig } from '@/types/crud';
import { TABLE } from '@/lib/constants';
import { db, fetchAll } from '@/services/supabase';
import { fmtDate, kelasOf } from '@/utils/format';

export type Siswa = {
  id: number;
  nama_lengkap: string;
  no_registrasi?: string | null;
  nomor_ponsel?: number | string | null;
  asal_sekolah?: string | null;
  tingkat_kelas?: number | null;
  tingkat_kelas_label?: string | null;
  nama_kelas?: string | null;
  pilihan_program_bimbel?: string | null;
  tanggal_pendaftaran?: string | null;
  deleted_at?: string | null;
  rfid_uid?: string | null;
};

const failIfError = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export const siswaConfig: CrudConfig<Siswa> = {
  title: 'Pelajar',
  singular: 'pelajar',
  searchFields: ['nama_lengkap', 'no_registrasi', 'asal_sekolah', 'nama_kelas', 'pilihan_program_bimbel'],
  getSearchText: row => [
    row.nama_lengkap, row.no_registrasi, row.nomor_ponsel, row.asal_sekolah,
    row.nama_kelas, row.pilihan_program_bimbel, row.nomor_ponsel,
  ].join(' '),
  searchPlaceholder: 'Cari nama, No. Reg, sekolah, atau kelas…',
  emptyMessage: 'Belum ada pelajar.',
  fields: [
    { name: 'nama_lengkap', label: 'Nama lengkap', required: true, full: true },
    { name: 'no_registrasi', label: 'No. Registrasi' },
    { name: 'nomor_ponsel', label: 'Nomor ponsel', type: 'tel' },
    { name: 'asal_sekolah', label: 'Asal sekolah' },
    { name: 'nama_kelas', label: 'Nama kelas' },
    { name: 'pilihan_program_bimbel', label: 'Program' },
    { name: 'deleted_at', label: 'Dihapus pada', readOnly: true },
    { name: 'rfid_uid', label: 'Data kartu', readOnly: true },
  ],
  columns: [
    {
      key: 'nama_lengkap',
      label: 'Pelajar',
      className: 'c-name',
      render: row => createElement('div', null,
        createElement('b', null, row.nama_lengkap || '-'),
        createElement('small', null, row.no_registrasi ? `${row.no_registrasi} · ` : '', row.asal_sekolah || ''),
      ),
    },
    { key: 'kelas', label: 'Tingkat Kelas', className: 'c-kelas', render: row => kelasOf(row) ? createElement('span', { className: 'pill' }, kelasOf(row)) : '-' },
    { key: 'nama_kelas', label: 'Nama Kelas', className: 'c-nk', render: row => row.nama_kelas || '-' },
    { key: 'pilihan_program_bimbel', label: 'Program', className: 'c-prog', render: row => row.pilihan_program_bimbel || '-' },
    { key: 'tanggal_pendaftaran', label: 'Terdaftar', className: 'c-date', render: row => fmtDate(row.tanggal_pendaftaran) },
  ],
  async load() {
    const { data, error } = await fetchAll(() => db.from(TABLE).select('*').is('deleted_at', null).order('id', { ascending: false }));
    failIfError(error);
    return (data || []) as Siswa[];
  },
  async save(values, existing) {
    const payload = { ...values, nama_lengkap: String(values.nama_lengkap || '').trim() };
    if (!payload.nama_lengkap) throw new Error('Nama lengkap wajib diisi.');
    const result = existing
      ? await db.from(TABLE).update(payload).eq('id', existing.id)
      : await db.from(TABLE).insert(payload);
    failIfError(result.error);
  },
  async remove(row) {
    const { error } = await db.from(TABLE).update({ deleted_at: new Date().toISOString() }).eq('id', row.id);
    failIfError(error);
  },
};
