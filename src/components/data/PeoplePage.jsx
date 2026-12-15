'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../Icon';
import Modal from '../Modal';
import { db, fetchAll } from '@/lib/supabase';
import { ask, toast } from '@/lib/ui';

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
      db.from('users').select('id,nama,role,rfid_uid,active').eq('role', role).order('nama').order('id'),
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
    return people.filter(p =>
      !needle || `${p.nama || ''} ${p.rfid_uid || ''}`.toLowerCase().includes(needle),
    );
  }, [people, q]);

  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const nama = String(form.get('nama') || '').trim();
    const rfid_uid = String(form.get('rfid_uid') || '').trim().toUpperCase();
    if (!nama) return toast('Nama wajib diisi', 'err');
    setSaving(true);
    const payload = { nama, rfid_uid: rfid_uid || null, role, active: true };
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
            placeholder="Cari nama atau UID kartu…"
            aria-label={`Cari ${title.toLowerCase()}`}
            value={qInput}
            onChange={e => setQInput(e.target.value)}
          />
        </div>
      </div>

      <div className="card tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Nama</th><th>UID Kartu</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {status === 'error' ? (
              <tr><td colSpan={4} className="empty">Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
            ) : status === 'loading' ? (
              <tr><td colSpan={4} className="empty">Memuat data…</td></tr>
            ) : rows.length ? (
              rows.map(person => (
                <tr key={person.id}>
                  <td className="c-name"><b>{person.nama || '-'}</b></td>
                  <td className="c-nk">{person.rfid_uid || '-'}</td>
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
                <td colSpan={4} className="empty">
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
                <label>
                  UID kartu
                  <input
                    name="rfid_uid"
                    defaultValue={editing.rfid_uid || ''}
                    placeholder="Contoh: A1B2C3D4"
                    disabled={saving}
                    onBlur={e => {
                      e.target.value = e.target.value.trim().toUpperCase();
                    }}
                  />
                </label>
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
