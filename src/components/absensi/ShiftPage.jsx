'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from '../Icon';
import { db } from '@/lib/supabase';
import { ask, toast } from '@/lib/ui';

const EMPTY = { nama_shift: '', start_time: '07:00', end_time: '15:00', tolerance_minutes: 10 };

export default function ShiftPage() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('loading');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    const { data, error } = await db
      .from('shifts')
      .select('id,nama_shift,start_time,end_time,tolerance_minutes')
      .order('start_time');
    if (error) {
      setStatus('error');
      toast('Gagal memuat shift: ' + error.message, 'err');
      return;
    }
    setRows(data || []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function edit(row) {
    setEditingId(row.id);
    setForm({
      nama_shift: row.nama_shift || '',
      start_time: String(row.start_time || '').slice(0, 5),
      end_time: String(row.end_time || '').slice(0, 5),
      tolerance_minutes: row.tolerance_minutes ?? 0,
    });
  }

  function reset() {
    setEditingId(null);
    setForm(EMPTY);
  }

  async function save(event) {
    event.preventDefault();
    const namaShift = form.nama_shift.trim();
    const tolerance = Number(form.tolerance_minutes);
    if (!namaShift) return toast('Nama shift wajib diisi.', 'err');
    if (!form.start_time || !form.end_time) return toast('Jam masuk dan pulang wajib diisi.', 'err');
    if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 180) {
      return toast('Toleransi harus berupa angka 0–180 menit.', 'err');
    }

    setSaving(true);
    const payload = {
      nama_shift: namaShift,
      start_time: form.start_time,
      end_time: form.end_time,
      tolerance_minutes: tolerance,
    };
    const { error } = editingId
      ? await db.from('shifts').update(payload).eq('id', editingId)
      : await db.from('shifts').insert(payload);
    setSaving(false);
    if (error) {
      toast(error.message, 'err');
      return;
    }
    toast(editingId ? 'Shift diperbarui' : 'Shift ditambahkan');
    reset();
    await load();
  }

  async function remove(row) {
    if (!(await ask(`Hapus shift ${row.nama_shift}? Riwayat absensi yang sudah menggunakan shift ini tetap tersimpan.`))) return;
    const { error } = await db.from('shifts').delete().eq('id', row.id);
    if (error) {
      toast(error.message, 'err');
      return;
    }
    if (editingId === row.id) reset();
    toast('Shift dihapus');
    await load();
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>Shift</h1>
          <p className="muted">Atur jam kerja dan toleransi keterlambatan untuk absensi.</p>
        </div>
      </div>

      <div className="shift-layout">
        <section className="card shift-form">
          <h2>{editingId ? 'Edit Shift' : 'Tambah Shift'}</h2>
          <form className="shift-fields" onSubmit={save}>
            <label>
              Nama shift
              <input
                value={form.nama_shift}
                onChange={event => setForm(current => ({ ...current, nama_shift: event.target.value }))}
                placeholder="Contoh: Pagi"
                disabled={saving}
              />
            </label>
            <div className="shift-time">
              <label>
                Jam masuk
                <input
                  type="time"
                  value={form.start_time}
                  onChange={event => setForm(current => ({ ...current, start_time: event.target.value }))}
                  disabled={saving}
                />
              </label>
              <label>
                Jam pulang
                <input
                  type="time"
                  value={form.end_time}
                  onChange={event => setForm(current => ({ ...current, end_time: event.target.value }))}
                  disabled={saving}
                />
              </label>
            </div>
            <label>
              Toleransi terlambat
              <div className="shift-suffix">
                <input
                  type="number"
                  min="0"
                  max="180"
                  value={form.tolerance_minutes}
                  onChange={event => setForm(current => ({ ...current, tolerance_minutes: event.target.value }))}
                  disabled={saving}
                />
                <span>menit</span>
              </div>
            </label>
            <div className="shift-actions">
              {editingId && (
                <button type="button" className="btn ghost" onClick={reset} disabled={saving}>Batal</button>
              )}
              <button type="submit" className="btn" disabled={saving}>
                <Icon name={editingId ? 'check' : 'plus'} />
                {saving ? 'Menyimpan…' : editingId ? 'Simpan perubahan' : 'Tambah shift'}
              </button>
            </div>
          </form>
        </section>

        <section className="card tbl-wrap shift-table">
          <table className="tbl">
            <thead>
              <tr>
                <th>Nama Shift</th>
                <th>Jam Masuk</th>
                <th>Jam Pulang</th>
                <th>Toleransi</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {status === 'error' ? (
                <tr><td colSpan={5} className="empty">Data shift tidak bisa dimuat.</td></tr>
              ) : status === 'loading' ? (
                <tr><td colSpan={5} className="empty">Memuat shift…</td></tr>
              ) : rows.length ? (
                rows.map(row => (
                  <tr key={row.id}>
                    <td><b>{row.nama_shift}</b></td>
                    <td>{String(row.start_time).slice(0, 5)}</td>
                    <td>{String(row.end_time).slice(0, 5)}</td>
                    <td>{row.tolerance_minutes ?? 0} menit</td>
                    <td className="shift-row-actions">
                      <button type="button" className="btn ghost" onClick={() => edit(row)}>Edit</button>
                      <button type="button" className="btn ghost" onClick={() => remove(row)}>Hapus</button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={5} className="empty">Belum ada shift. Tambahkan shift pertama.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
