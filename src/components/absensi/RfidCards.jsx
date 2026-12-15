'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../Icon';
import { db, fetchAll } from '@/lib/supabase';
import { ROLE_LABEL } from '@/lib/attendance';
import { ask, toast } from '@/lib/ui';

function normalizeUid(value) {
  return String(value || '').trim().replace(/[\s:-]/g, '').toUpperCase();
}

export default function RfidCards({ query = '', refreshToken, onChanged }) {
  const [cards, setCards] = useState([]);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [uidDraft, setUidDraft] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data, error } = await fetchAll(() =>
      db
        .from('users')
        .select('id,nama,role,rfid_uid,active')
        .not('rfid_uid', 'is', null)
        .neq('rfid_uid', '')
        .order('nama')
        .order('id'),
    );
    setRefreshing(false);
    if (error) {
      setStatus('error');
      toast('Gagal memuat kartu RFID: ' + error.message, 'err');
      return;
    }
    setCards(data || []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return cards.filter(card => !needle || `${card.nama || ''} ${card.rfid_uid || ''}`.toLowerCase().includes(needle));
  }, [cards, query]);

  async function saveUid(card) {
    const uid = normalizeUid(uidDraft);
    if (!/^(?:[0-9A-F]{2}){2,16}$/.test(uid)) {
      toast('UID harus berupa 4–32 digit heksadesimal.', 'err');
      return;
    }
    setBusyId(card.id);
    const { error } = await db.from('users').update({ rfid_uid: uid }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      toast(error.code === '23505' ? 'UID kartu sudah dipakai orang lain.' : error.message, 'err');
      return;
    }
    setEditingId(null);
    toast('UID kartu diperbarui');
    await load();
    onChanged?.();
  }

  async function removeUid(card) {
    if (!(await ask(`Hapus UID kartu ${card.rfid_uid} dari ${card.nama}? Data orang dan riwayat absensi tetap disimpan.`))) return;
    setBusyId(card.id);
    const { error } = await db.from('users').update({ rfid_uid: null }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      toast(error.message, 'err');
      return;
    }
    toast('UID kartu dilepas');
    await load();
    onChanged?.();
  }

  async function toggleActive(card) {
    const active = !card.active;
    if (!active && !(await ask(`Nonaktifkan kartu ${card.rfid_uid} untuk ${card.nama}? Pengguna ini tidak dapat melakukan absensi sampai diaktifkan kembali.`))) return;
    setBusyId(card.id);
    const { error } = await db.from('users').update({ active }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      toast(error.message, 'err');
      return;
    }
    toast(active ? 'Kartu dan pengguna diaktifkan' : 'Kartu dan pengguna dinonaktifkan');
    await load();
    onChanged?.();
  }

  function beginEdit(card) {
    setEditingId(card.id);
    setUidDraft(card.rfid_uid || '');
  }

  return (
    <section className="card rfid-card-manager" aria-labelledby="rfid-cards-heading">
      <header className="rfid-card-heading">
        <div>
          <h2 id="rfid-cards-heading">Kartu RFID terdaftar</h2>
          <p className="muted">Menonaktifkan kartu juga menonaktifkan pengguna untuk absensi. Menghapus UID tidak menghapus data atau riwayat absensi.</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Muat ulang daftar kartu" disabled={refreshing} onClick={load}>
          <Icon name="refresh" />
        </button>
      </header>
      <div className="tbl-wrap">
        <table className="tbl att">
          <thead>
            <tr><th>Nama</th><th>Peran</th><th>UID kartu</th><th>Status</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {status === 'error' ? (
              <tr><td colSpan={5} className="empty">Daftar kartu tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
            ) : status === 'loading' ? (
              <tr><td colSpan={5} className="empty">Memuat daftar kartu…</td></tr>
            ) : rows.length ? (
              rows.map(card => {
                const busy = busyId === card.id;
                const editing = editingId === card.id;
                return (
                  <tr key={card.id} data-id={card.id}>
                    <td className="c-name"><b>{card.nama || '-'}</b></td>
                    <td className="c-kelas"><span className="pill">{ROLE_LABEL[card.role] || card.role || '-'}</span></td>
                    <td className="rfid-card-uid">
                      {editing ? (
                        <form
                          className="rfid-card-edit"
                          onSubmit={event => {
                            event.preventDefault();
                            saveUid(card);
                          }}
                        >
                          <input aria-label={`UID kartu ${card.nama}`} value={uidDraft} onChange={event => setUidDraft(event.target.value)} disabled={busy} autoFocus />
                          <button type="submit" className="btn ghost" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
                          <button type="button" className="btn ghost" disabled={busy} onClick={() => setEditingId(null)}>Batal</button>
                        </form>
                      ) : (
                        <small>{card.rfid_uid}</small>
                      )}
                    </td>
                    <td className="c-kelas"><span className={card.active ? 'pill ok' : 'pill bad'}>{card.active ? 'Aktif' : 'Nonaktif'}</span></td>
                    <td className="rfid-card-actions">
                      {!editing && (
                        <>
                          <button type="button" className="btn ghost" disabled={!!busyId} onClick={() => beginEdit(card)}>Edit UID</button>
                          <button type="button" className="btn ghost" disabled={!!busyId} onClick={() => toggleActive(card)}>{card.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                          <button type="button" className="btn ghost" disabled={!!busyId} onClick={() => removeUid(card)}>Hapus UID</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr><td colSpan={5} className="empty">{cards.length ? 'Tidak ada kartu yang cocok dengan pencarian.' : 'Belum ada kartu RFID terdaftar.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
