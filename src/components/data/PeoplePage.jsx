'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../Icon';
import Modal from '../Modal';
import { db, fetchAll } from '@/lib/supabase';
import { ask, toast } from '@/lib/ui';

const SUBJECTS = [
  'Matematika',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Fisika',
  'Kimia',
  'Biologi',
  'Ekonomi',
  'Geografi',
  'Sejarah',
  'Sosiologi',
  'PPKn',
  'Informatika',
  'Persiapan UTBK',
];

export default function PeoplePage({ role, title }) {
  const [people, setPeople] = useState([]);
  const [status, setStatus] = useState('loading');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data, error } = await fetchAll(() =>
      db
        .from('users')
        .select(
          role === 'pengajar'
            ? 'id,nama,role,kode_pengajar,nomor_ponsel,alamat,mata_pelajaran,active'
            : 'id,nama,role,nomor_ponsel,alamat,posisi,active',
        )
        .eq('role', role)
        .order('nama')
        .order('id'),
    );
    setRefreshing(false);
    if (error) {
      setStatus('error');
      toast('Gagal memuat data: ' + error.message, 'err');
      return;
    }
    setPeople(data || []);
    setStatus('ready');
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput), 200);
    return () => clearTimeout(t);
  }, [qInput]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return people.filter(p => {
      const searchable = [
        p.nama,
        p.kode_pengajar,
        p.nomor_ponsel,
        p.alamat,
        p.posisi,
        ...(p.mata_pelajaran || []),
      ];
      return !needle || searchable.join(' ').toLowerCase().includes(needle);
    });
  }, [people, q]);

  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const nama = String(form.get('nama') || '').trim();
    if (!nama) return toast('Nama wajib diisi', 'err');
    const payload = {
      nama,
      role,
      active: editing?.id ? editing.active : true,
      nomor_ponsel: String(form.get('nomor_ponsel') || '').trim() || null,
      alamat: String(form.get('alamat') || '').trim() || null,
      ...(role === 'pengajar'
        ? {
            kode_pengajar: String(form.get('kode_pengajar') || '').trim() || null,
            mata_pelajaran: form.getAll('mata_pelajaran').map(String),
          }
        : { posisi: String(form.get('posisi') || '').trim() || null }),
    };
    setSaving(true);
    const { error } = editing?.id
      ? await db.from('users').update(payload).eq('id', editing.id)
      : await db.from('users').insert(payload);
    setSaving(false);
    if (error) return toast(error.message, 'err');
    toast(editing?.id ? 'Perubahan disimpan' : `${title} ditambahkan`);
    setEditing(null);
    await load();
  }

  async function deactivate(person) {
    if (!(await ask(`Nonaktifkan ${person.nama}?`))) return;
    const { error } = await db.from('users').update({ active: false }).eq('id', person.id);
    if (error) return toast(error.message, 'err');
    toast(`${title} dinonaktifkan`);
    await load();
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>{title}</h1>
          <p className="muted">
            {status === 'loading'
              ? 'Memuat data…'
              : `${rows.length} ${title.toLowerCase()}${q ? ` dari ${people.length}` : ''}`}
          </p>
        </div>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={load}>
            <Icon name="refresh" />
          </button>
          <button type="button" className="btn" onClick={() => setEditing({})}>
            <Icon name="plus" />Tambah {title.toLowerCase()}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input
            type="search"
            placeholder={role === 'pengajar' ? 'Cari nama, kode, ponsel, atau mata pelajaran…' : 'Cari nama, ponsel, alamat, atau posisi…'}
            aria-label={`Cari ${title.toLowerCase()}`}
            value={qInput}
            onChange={e => setQInput(e.target.value)}
          />
        </div>
      </div>

      <div className="card tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Nama Lengkap</th>
              {role === 'pengajar' && <th>Kode Pengajar</th>}
              <th>No. Ponsel</th>
              <th>Alamat</th>
              <th>{role === 'pengajar' ? 'Mata Pelajaran yang Diajar' : 'Posisi'}</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {status === 'error' ? (
              <tr><td colSpan={role === 'pengajar' ? 7 : 6} className="empty">Data tidak bisa dimuat. Periksa koneksi dan jalankan migrasi `supabase/people-schema.sql`, lalu klik muat ulang.</td></tr>
            ) : status === 'loading' ? (
              <tr><td colSpan={role === 'pengajar' ? 7 : 6} className="empty">Memuat data…</td></tr>
            ) : rows.length ? (
              rows.map(person => (
                <tr key={person.id}>
                  <td className="c-name"><b>{person.nama || '-'}</b></td>
                  {role === 'pengajar' && <td className="c-nk">{person.kode_pengajar || '-'}</td>}
                  <td className="c-nk">{person.nomor_ponsel || '-'}</td>
                  <td>{person.alamat || '-'}</td>
                  <td>{role === 'pengajar' ? (person.mata_pelajaran || []).join(', ') || '-' : person.posisi || '-'}</td>
                  <td className="c-kelas">
                    <span className={person.active ? 'pill ok' : 'pill bad'}>{person.active ? 'Aktif' : 'Tidak aktif'}</span>
                  </td>
                  <td className="c-act">
                    <button type="button" className="icon-btn" aria-label={`Edit ${person.nama}`} onClick={() => setEditing(person)}>
                      <Icon name="edit" />
                    </button>
                    {person.active && (
                      <button type="button" className="icon-btn" aria-label={`Nonaktifkan ${person.nama}`} onClick={() => deactivate(person)}>
                        <Icon name="trash" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={role === 'pengajar' ? 7 : 6} className="empty">
                  {people.length ? `Tidak ada ${title.toLowerCase()} yang cocok.` : `Belum ada ${title.toLowerCase()}. Klik “Tambah ${title.toLowerCase()}” untuk memulai.`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal className="drawer" label={`${editing.id ? 'Edit' : 'Tambah'} ${title.toLowerCase()}`} onClose={() => !saving && setEditing(null)}>
          <form className="df" onSubmit={submit}>
            <header className="dh">
              <h2>{editing.id ? 'Edit' : 'Tambah'} {title.toLowerCase()}</h2>
              <button type="button" className="icon-btn" aria-label="Tutup" disabled={saving} onClick={() => setEditing(null)}>
                <Icon name="x" />
              </button>
            </header>
            <div className="db">
              <div className="fg">
                <label>
                  Nama lengkap
                  <input name="nama" defaultValue={editing.nama || ''} required disabled={saving} autoFocus />
                </label>
                {role === 'pengajar' && (
                  <label>
                    Kode pengajar
                    <input name="kode_pengajar" defaultValue={editing.kode_pengajar || ''} disabled={saving} />
                  </label>
                )}
                <label>
                  No. ponsel
                  <input name="nomor_ponsel" type="tel" defaultValue={editing.nomor_ponsel || ''} placeholder="08xx…" disabled={saving} />
                </label>
                <label className="full">
                  Alamat
                  <textarea name="alamat" rows={3} defaultValue={editing.alamat || ''} disabled={saving} />
                </label>
                {role === 'pengajar' ? (
                  <label className="full">
                    Mata pelajaran yang diajar
                    <select name="mata_pelajaran" multiple size={Math.min(SUBJECTS.length, 7)} defaultValue={editing.mata_pelajaran || []} disabled={saving} aria-describedby="subjects-hint">
                      {SUBJECTS.map(subject => <option key={subject} value={subject}>{subject}</option>)}
                    </select>
                    <small id="subjects-hint">Pilih satu atau beberapa mata pelajaran. Gunakan Ctrl (Windows/Linux) atau Command (Mac) untuk memilih lebih dari satu.</small>
                  </label>
                ) : (
                  <label>
                    Posisi
                    <input name="posisi" defaultValue={editing.posisi || ''} disabled={saving} />
                  </label>
                )}
              </div>
            </div>
            <footer className="ff">
              <button type="button" className="btn ghost" disabled={saving} onClick={() => setEditing(null)}>Batal</button>
              <button type="submit" className="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  );
}
