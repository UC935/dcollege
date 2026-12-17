'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '@/components/ui/Icon';
import { db, fetchAll } from '@/services/supabase';
import { ROLE_LABEL } from '@/services/attendance';
import { ask, toast } from '@/services/ui-events';
import Modal from '@/components/ui/Modal';

function normalizeUid(value) {
  return String(value || '').trim().replace(/[\s:-]/g, '').toUpperCase();
}

export default function RfidCards({ query = '', refreshToken, onChanged }) {
  const [cards, setCards] = useState([]);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editingCard, setEditingCard] = useState(false);
  const [uidDraft, setUidDraft] = useState('');
  const [activeDraft, setActiveDraft] = useState(true);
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

  async function saveCard(card) {
    const uid = normalizeUid(uidDraft);
    if (!/^(?:[0-9A-F]{2}){2,16}$/.test(uid)) {
      toast('UID harus berupa 4–32 digit heksadesimal.', 'err');
      return;
    }
    if (card.active && !activeDraft && !(await ask(`Nonaktifkan kartu ${card.rfid_uid} untuk ${card.nama}? Pengguna ini tidak dapat melakukan absensi sampai diaktifkan kembali.`))) return;
    setBusyId(card.id);
    const { error } = await db.from('users').update({ rfid_uid: uid, active: activeDraft }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      toast(error.code === '23505' ? 'UID kartu sudah dipakai orang lain.' : error.message, 'err');
      return;
    }
    setSelected(null);
    setEditingCard(false);
    toast('Data kartu diperbarui');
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
    setSelected(null);
    setEditingCard(false);
    await load();
    onChanged?.();
  }

  function openCard(card) {
    setSelected(card);
    setEditingCard(false);
    setUidDraft(card.rfid_uid || '');
    setActiveDraft(!!card.active);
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
            <tr><th>Nama</th><th>Peran</th><th>UID kartu</th><th>Status kartu</th></tr>
          </thead>
          <tbody>
            {status === 'error' ? (
              <tr><td colSpan={4} className="empty">Daftar kartu tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
            ) : status === 'loading' ? (
              <tr><td colSpan={4} className="empty">Memuat daftar kartu…</td></tr>
            ) : rows.length ? (
              rows.map(card => (
                  <tr
                    key={card.id}
                    data-id={card.id}
                    tabIndex={0}
                    onClick={() => openCard(card)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' && event.target === event.currentTarget) openCard(card);
                    }}
                  >
                    <td className="c-name"><b>{card.nama || '-'}</b></td>
                    <td className="c-kelas"><span className="pill">{ROLE_LABEL[card.role] || card.role || '-'}</span></td>
                    <td className="rfid-card-uid"><small>{card.rfid_uid}</small></td>
                    <td className="c-kelas"><span className={card.active ? 'pill ok' : 'pill bad'}>{card.active ? 'Aktif' : 'Nonaktif'}</span></td>
                  </tr>
                ))
            ) : (
              <tr><td colSpan={4} className="empty">{cards.length ? 'Tidak ada kartu yang cocok dengan pencarian.' : 'Belum ada kartu RFID terdaftar.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {selected && (
        <Modal
          className="drawer"
          label={`${editingCard ? 'Edit' : 'Detail'} kartu ${selected.nama}`}
          onClose={() => {
            if (!busyId) {
              setSelected(null);
              setEditingCard(false);
            }
          }}
        >
          <div className="df">
            <header className="dh">
              <div className="vh">
                <span className="av lg">{(selected.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
                <div>
                  <h2>{selected.nama || '-'}</h2>
                  <small>{ROLE_LABEL[selected.role] || selected.role}</small>
                </div>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup" disabled={!!busyId} onClick={() => {
                setSelected(null);
                setEditingCard(false);
              }}>
                <Icon name="x" />
              </button>
            </header>
            <div className="db">
              <section className="vsec">
                <h3>Data kartu</h3>
                {editingCard ? (
                  <form
                    className="fg"
                    onSubmit={event => {
                      event.preventDefault();
                      saveCard(selected);
                    }}
                  >
                    <label className="full">
                      UID Kartu
                      <input
                        value={uidDraft}
                        onChange={event => setUidDraft(event.target.value)}
                        disabled={busyId === selected.id}
                        autoFocus
                        required
                      />
                    </label>
                    <label className="full">
                      Status kartu
                      <select
                        value={activeDraft ? 'active' : 'inactive'}
                        onChange={event => setActiveDraft(event.target.value === 'active')}
                        disabled={busyId === selected.id}
                      >
                        <option value="active">Aktif</option>
                        <option value="inactive">Nonaktif</option>
                      </select>
                    </label>
                    <footer className="ff full">
                      <button type="button" className="btn ghost" disabled={!!busyId} onClick={() => setEditingCard(false)}>Batal</button>
                      <button type="submit" className="btn" disabled={!!busyId}>
                        {busyId === selected.id ? 'Menyimpan…' : 'Simpan'}
                      </button>
                    </footer>
                  </form>
                ) : (
                  <dl className="kv">
                    <div><dt>UID Kartu</dt><dd>{selected.rfid_uid || <span className="muted">-</span>}</dd></div>
                    <div><dt>Status kartu</dt><dd><span className={selected.active ? 'pill ok' : 'pill bad'}>{selected.active ? 'Aktif' : 'Nonaktif'}</span></dd></div>
                  </dl>
                )}
              </section>
            </div>
            {!editingCard && (
              <footer className="dfoot">
                <button type="button" className="btn ghost del" disabled={!!busyId} onClick={() => removeUid(selected)}>
                  <Icon name="trash" size={16} />Hapus
                </button>
                <button type="button" className="btn" onClick={() => setEditingCard(true)}><Icon name="edit" size={16} />Edit</button>
              </footer>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
