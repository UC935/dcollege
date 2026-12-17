import { createElement } from 'react';
import type { CrudConfig } from '@/types/crud';
import { db, fetchAll } from '@/services/supabase';

export type Karyawan = {
  id: string;
  nama: string;
  nomor_identitas?: string | null;
  jenis_kelamin?: string | null;
  tanggal_lahir?: string | null;
  email?: string | null;
  nomor_ponsel?: string | null;
  alamat?: string | null;
  pendidikan_terakhir?: string | null;
  tanggal_mulai?: string | null;
  posisi?: string | null;
  unit_kerja?: string | null;
  rfid_uid?: string | null;
  active: boolean;
  role: 'karyawan';
  active: boolean;
  role: 'karyawan';
};

const failIfError = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export const karyawanConfig: CrudConfig<Karyawan> = {
  title: 'Karyawan',
  singular: 'karyawan',
  searchFields: ['nama', 'nomor_identitas', 'email', 'nomor_ponsel', 'posisi', 'unit_kerja'],
  getSearchText: row => [
    row.nama, row.nomor_identitas, row.jenis_kelamin, row.tanggal_lahir, row.email, row.nomor_ponsel,
    row.alamat, row.pendidikan_terakhir, row.tanggal_mulai, row.posisi, row.unit_kerja, row.rfid_uid,
  ].join(' '),
  searchPlaceholder: 'Cari nama, identitas, kontak, atau detail pekerjaan…',
  defaults: { role: 'karyawan', active: true },
  fields: [
    { name: 'nama', label: 'Nama lengkap', required: true, full: true },
    { name: 'nomor_identitas', label: 'NIK / nomor identitas' },
    { name: 'jenis_kelamin', label: 'Jenis kelamin', type: 'select', options: ['Laki-laki', 'Perempuan'].map(value => ({ label: value, value })) },
    { name: 'tanggal_lahir', label: 'Tanggal lahir', type: 'date' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'nomor_ponsel', label: 'No. ponsel', type: 'tel' },
    { name: 'pendidikan_terakhir', label: 'Pendidikan terakhir', type: 'select', options: ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'].map(value => ({ label: value, value })) },
    { name: 'tanggal_mulai', label: 'Tanggal mulai bekerja', type: 'date' },
    { name: 'posisi', label: 'Posisi / jabatan' },
    { name: 'unit_kerja', label: 'Unit kerja' },
    { name: 'rfid_uid', label: 'Data kartu', readOnly: true },
    { name: 'alamat', label: 'Alamat', type: 'textarea', full: true },
    { name: 'active', label: 'Aktif', type: 'checkbox', full: true },
  ],
  columns: [
    { key: 'nama', label: 'Nama Lengkap', render: row => createElement('b', null, row.nama || '-') },
    { key: 'nomor_identitas', label: 'NIK / Identitas', render: row => row.nomor_identitas || '-' },
    { key: 'email', label: 'Email', render: row => row.email || '-' },
    { key: 'nomor_ponsel', label: 'No. Ponsel', render: row => row.nomor_ponsel || '-' },
    { key: 'jenis_kelamin', label: 'Jenis Kelamin', render: row => row.jenis_kelamin || '-' },
    { key: 'tanggal_lahir', label: 'Tanggal Lahir', render: row => row.tanggal_lahir || '-' },
    { key: 'alamat', label: 'Alamat', render: row => row.alamat || '-' },
    { key: 'pendidikan_terakhir', label: 'Pendidikan', render: row => row.pendidikan_terakhir || '-' },
    { key: 'tanggal_mulai', label: 'Tanggal Mulai', render: row => row.tanggal_mulai || '-' },
    { key: 'posisi', label: 'Posisi', render: row => row.posisi || '-' },
    { key: 'unit_kerja', label: 'Unit Kerja', render: row => row.unit_kerja || '-' },
    { key: 'rfid_uid', label: 'Data Kartu', render: row => row.rfid_uid || 'Belum terdaftar' },
    { key: 'active', label: 'Status', render: row => createElement('span', { className: row.active ? 'pill ok' : 'pill bad' }, row.active ? 'Aktif' : 'Tidak aktif') },
  ],
  async load() {
    const { data, error } = await fetchAll(() => db.from('users')
      .select('id,nama,role,nomor_identitas,jenis_kelamin,tanggal_lahir,email,nomor_ponsel,alamat,pendidikan_terakhir,tanggal_mulai,posisi,unit_kerja,rfid_uid,active')
      .eq('role', 'karyawan')
      .order('nama')
      .order('id'));
    failIfError(error);
    return (data || []) as Karyawan[];
  },
  async save(values, existing) {
    const payload = {
      ...values,
      nama: String(values.nama || '').trim(),
      role: 'karyawan',
      email: String(values.email || '').trim().toLowerCase() || null,
    };
    if (!payload.nama) throw new Error('Nama wajib diisi.');
    const result = existing
      ? await db.from('users').update(payload).eq('id', existing.id)
      : await db.from('users').insert(payload);
    failIfError(result.error);
  },
  async remove(row) {
    const { error } = await db.from('users').update({ active: false }).eq('id', row.id);
    failIfError(error);
  },
};
