import { createElement, type ChangeEvent } from 'react';
import type { CrudConfig } from '@/types/crud';
import { db, fetchAll } from '@/services/supabase';

const SUBJECTS = [
  'Matematika', 'Bahasa Indonesia', 'Bahasa Inggris', 'Fisika', 'Kimia', 'Biologi',
  'Ekonomi', 'Geografi', 'Sejarah', 'Sosiologi', 'PPKn', 'Informatika', 'Persiapan UTBK',
];

export type Guru = {
  id: string;
  nama: string;
  kode_pengajar?: string | null;
  nomor_identitas?: string | null;
  jenis_kelamin?: string | null;
  tanggal_lahir?: string | null;
  email?: string | null;
  nomor_ponsel?: string | null;
  alamat?: string | null;
  pendidikan_terakhir?: string | null;
  tanggal_mulai?: string | null;
  mata_pelajaran?: string[] | null;
  rfid_uid?: string | null;
  active: boolean;
  role: 'pengajar';
  active: boolean;
  role: 'pengajar';
};

const failIfError = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export const guruConfig: CrudConfig<Guru> = {
  title: 'Pengajar',
  singular: 'pengajar',
  searchFields: ['nama', 'kode_pengajar', 'nomor_identitas', 'email', 'nomor_ponsel'],
  getSearchText: row => [
    row.nama, row.kode_pengajar, row.nomor_identitas, row.jenis_kelamin, row.tanggal_lahir,
    row.email, row.nomor_ponsel, row.alamat, row.pendidikan_terakhir, row.tanggal_mulai,
    row.rfid_uid, ...(row.mata_pelajaran || []),
  ].join(' '),
  searchPlaceholder: 'Cari nama, identitas, kontak, atau kode pengajar…',
  emptyMessage: 'Belum ada pengajar. Tambahkan pengajar untuk memulai.',
  defaults: { role: 'pengajar', active: true, mata_pelajaran: [] },
  fields: [
    { name: 'nama', label: 'Nama lengkap', required: true, full: true },
    { name: 'kode_pengajar', label: 'Kode pengajar' },
    { name: 'nomor_identitas', label: 'NIK / nomor identitas' },
    { name: 'jenis_kelamin', label: 'Jenis kelamin', type: 'select', options: ['Laki-laki', 'Perempuan'].map(value => ({ label: value, value })) },
    { name: 'tanggal_lahir', label: 'Tanggal lahir', type: 'date' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'nomor_ponsel', label: 'No. ponsel', type: 'tel' },
    { name: 'pendidikan_terakhir', label: 'Pendidikan terakhir', type: 'select', options: ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'].map(value => ({ label: value, value })) },
    { name: 'tanggal_mulai', label: 'Tanggal mulai bekerja', type: 'date' },
    { name: 'rfid_uid', label: 'Data kartu', readOnly: true },
    {
      name: 'mata_pelajaran',
      label: 'Mata pelajaran yang diajar',
      full: true,
      render: ({ value, disabled, onChange }) => {
        const selected = Array.isArray(value) ? value.filter((subject): subject is string => typeof subject === 'string') : [];
        return createElement(
          'fieldset',
          { className: 'full subject-picker', disabled },
          createElement('legend', null, 'Mata pelajaran yang diajar'),
          createElement('div', { className: 'subject-options' }, ...SUBJECTS.map(subject =>
            createElement('label', { key: subject },
              createElement('input', {
                type: 'checkbox',
                checked: selected.includes(subject),
                onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(
                  event.target.checked ? [...selected, subject] : selected.filter(item => item !== subject),
                ),
              }),
              subject,
            ),
          )),
        );
      },
    },
    { name: 'alamat', label: 'Alamat', type: 'textarea', full: true },
    { name: 'active', label: 'Aktif', type: 'checkbox', full: true },
  ],
  columns: [
    { key: 'nama', label: 'Nama Lengkap', render: row => createElement('b', null, row.nama || '-') },
    { key: 'kode_pengajar', label: 'Kode Pengajar', render: row => row.kode_pengajar || '-' },
    { key: 'nomor_identitas', label: 'NIK / Identitas', render: row => row.nomor_identitas || '-' },
    { key: 'email', label: 'Email', render: row => row.email || '-' },
    { key: 'nomor_ponsel', label: 'No. Ponsel', render: row => row.nomor_ponsel || '-' },
    { key: 'tanggal_lahir', label: 'Tanggal Lahir', render: row => row.tanggal_lahir || '-' },
    { key: 'alamat', label: 'Alamat', render: row => row.alamat || '-' },
    { key: 'pendidikan_terakhir', label: 'Pendidikan', render: row => row.pendidikan_terakhir || '-' },
    { key: 'tanggal_mulai', label: 'Tanggal Mulai', render: row => row.tanggal_mulai || '-' },
    { key: 'mata_pelajaran', label: 'Mata Pelajaran', render: row => row.mata_pelajaran?.join(', ') || '-' },
    { key: 'rfid_uid', label: 'Data Kartu', render: row => row.rfid_uid || 'Belum terdaftar' },
    { key: 'active', label: 'Status', render: row => createElement('span', { className: row.active ? 'pill ok' : 'pill bad' }, row.active ? 'Aktif' : 'Tidak aktif') },
  ],
  async load() {
    const { data, error } = await fetchAll(() => db.from('users')
      .select('id,nama,role,kode_pengajar,nomor_identitas,jenis_kelamin,tanggal_lahir,email,nomor_ponsel,alamat,pendidikan_terakhir,tanggal_mulai,mata_pelajaran,rfid_uid,active')
      .eq('role', 'pengajar')
      .order('nama')
      .order('id'));
    failIfError(error);
    return (data || []) as Guru[];
  },
  async save(values, existing) {
    const payload = {
      ...values,
      nama: String(values.nama || '').trim(),
      role: 'pengajar',
      email: String(values.email || '').trim().toLowerCase() || null,
      mata_pelajaran: values.mata_pelajaran || [],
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
  confirmRemove: row => `Nonaktifkan ${row.nama}? Data ini akan dipertahankan agar riwayat absensinya tetap tersimpan.`,
};
