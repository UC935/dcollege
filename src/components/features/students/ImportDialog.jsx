'use client';
import { useRef, useState } from 'react';
import Icon from '@/components/ui/Icon';
import Modal from '@/components/ui/Modal';
import { db } from '@/services/supabase';
import { TABLE } from '@/lib/constants';
import { blankStudent, downloadTemplate, loadXLSX, makePlan, mergeFees, parseSheet } from '@/services/student-excel';
import { schemaHint } from '@/utils/student-helpers';
import { toast } from '@/services/ui-events';

const Head = ({ t, onClose, disabled }) => (
  <header className="ih">
    <h2>{t}</h2>
    <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose} disabled={disabled}><Icon name="x" /></button>
  </header>
);

/* Impor dari Excel/CSV: pilih file → pratinjau → impor.
   `all` = daftar pelajar saat ini (dipakai mencocokkan No. Registrasi). onDone() memuat ulang daftar. */
export default function ImportDialog({ all, onClose, onDone }) {
  const fileRef = useRef(null);
  const parsed = useRef(null);
  const partial = useRef(false); // sudah ada baris yang masuk pada percobaan sebelumnya
  const [plan, setPlan] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [retry, setRetry] = useState(false);

  async function onFile(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const XLSX = await loadXLSX();
    if (!XLSX) return;
    try {
      const res = parseSheet(XLSX, XLSX.read(await f.arrayBuffer(), { type: 'array', codepage: 65001 }));
      if (!res) return toast('Judul kolom tidak dikenali. Unduh template untuk melihat format yang benar.', 'err');
      if (res.noName) return toast('Kolom “Nama lengkap” tidak ditemukan di file.', 'err');
      if (!res.rows.length) return toast('Tidak ada baris data di file.', 'err');
      parsed.current = res;
      partial.current = false;
      setRetry(false);
      setName(`${f.name} · ${res.rows.length} baris`);
      setPlan(makePlan(res, all));
    } catch {
      toast('File tidak bisa dibaca. Pastikan formatnya .xlsx, .xls, atau .csv.', 'err');
    }
  }

  async function run() {
    // Setelah percobaan yang sebagian berhasil, cocokkan ulang dengan data terbaru supaya yang sudah masuk diperbarui, bukan dobel.
    const p = partial.current ? makePlan(parsed.current, all) : plan;
    if (p !== plan) setPlan(p);
    const { items } = p;
    const ins = items.filter(i => !i.existing);
    const upd = items.filter(i => i.existing);
    const now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    let n = 0;
    setBusy(true);
    setDone(0);
    try {
      for (let i = 0; i < ins.length; i += 100) {
        // pelajar baru: 100 baris per permintaan
        const batch = ins.slice(i, i + 100).map(({ rec, fees }) => ({ ...blankStudent(), ...rec, rincian_biaya: mergeFees(fees), tanggal_pendaftaran: rec.tanggal_pendaftaran || now }));
        const { error } = await db.from(TABLE).insert(batch);
        if (error) throw error;
        n += batch.length;
        partial.current = true;
        setDone(n);
      }
      for (let i = 0; i < upd.length; i += 10) {
        // pelajar lama: hanya kolom yang terisi di file
        await Promise.all(
          upd.slice(i, i + 10).map(async ({ rec, fees, existing }) => {
            const body = { ...rec };
            if (Object.keys(fees).length) body.rincian_biaya = mergeFees(fees, existing);
            const { error } = await db.from(TABLE).update(body).eq('id', existing.id);
            if (error) throw error;
            n++;
            partial.current = true;
            setDone(n);
          }),
        );
      }
      onClose();
      toast(`Impor selesai: ${ins.length} pelajar baru, ${upd.length} diperbarui`);
      await onDone();
    } catch (err) {
      setBusy(false);
      setRetry(true);
      toast((n ? `${n} baris sudah masuk sebelum error. ` : '') + schemaHint(err), 'err');
      if (n) onDone();
    }
  }

  const input = <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={onFile} />;
  const pick = () => fileRef.current?.click();

  let body;
  if (!plan) {
    body = (
      <>
        <Head t="Impor dari Excel" onClose={onClose} />
        <div className="ib">
          <p>Pilih file <b>.xlsx</b>, <b>.xls</b>, atau <b>.csv</b>. Baris pertama berisi judul kolom; hanya <b>Nama lengkap</b> yang wajib diisi.</p>
          <p>Pelajar dengan <b>No. Registrasi</b> yang sudah ada akan <b>diperbarui</b> (hanya kolom yang terisi; kolom kosong tidak menghapus data). Selain itu ditambahkan sebagai pelajar baru.</p>
          <p className="muted">Rencana tes tidak ikut diimpor. File hasil “Unduh Excel” bisa langsung diimpor kembali.</p>
        </div>
        <footer className="if">
          <button type="button" className="btn ghost" onClick={downloadTemplate}><Icon name="down" size={16} />Unduh template</button>
          <button type="button" className="btn" onClick={pick}><Icon name="up" size={16} />Pilih file</button>
        </footer>
      </>
    );
  } else {
    const { items, skipped, ignored } = plan;
    const baru = items.filter(i => !i.existing).length;
    const noReg = items.filter(i => !i.rec.no_registrasi).length;
    const warns = [...skipped, ...items.flatMap(i => i.w.map(x => `Baris ${i.rowNo}: ${x}`))];
    body = (
      <>
        <Head t="Pratinjau impor" onClose={onClose} disabled={busy} />
        <div className="ib">
          <small>{name}</small>
          <div className="chips">
            <span className="pill ok">{baru} baru</span>
            <span className="pill">{items.length - baru} diperbarui</span>
            {skipped.length > 0 && <span className="pill bad">{skipped.length} dilewati</span>}
          </div>
          {items.length > 0 && (
            <div className="pvw">
              <table className="pv">
                <thead><tr><th>No. Reg</th><th>Nama</th><th>Kelas</th><th>Aksi</th></tr></thead>
                <tbody>
                  {items.slice(0, 6).map(i => (
                    <tr key={i.rowNo}>
                      <td>{i.rec.no_registrasi ? <span className="reg">{i.rec.no_registrasi}</span> : '-'}</td>
                      <td>{i.rec.nama_lengkap}</td>
                      <td>{i.rec.tingkat_kelas_label || '-'}</td>
                      <td>{i.existing ? 'Perbarui' : 'Baru'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {items.length > 6 && <small>…dan {items.length - 6} baris lainnya</small>}
          {noReg > 0 && <small>{noReg} baris tanpa No. Registrasi selalu ditambahkan sebagai pelajar baru.</small>}
          {ignored.length > 0 && <small>Kolom diabaikan: {ignored.join(', ')}</small>}
          {warns.length > 0 && (
            <ul className="warn">
              {warns.slice(0, 30).map((x, i) => <li key={i}>{x}</li>)}
              {warns.length > 30 && <li>…dan {warns.length - 30} catatan lainnya</li>}
            </ul>
          )}
        </div>
        <footer className="if">
          <button type="button" className="btn ghost" onClick={pick} disabled={busy}>Ganti file</button>
          <button type="button" className="btn" onClick={run} disabled={busy || !items.length}>
            {busy ? `Mengimpor ${done}/${items.length}…` : retry ? `Coba lagi (${items.length} pelajar)` : `Impor ${items.length} pelajar`}
          </button>
        </footer>
      </>
    );
  }

  return (
    <Modal className="dlg idlg" label="Impor pelajar dari Excel" backdrop locked={busy} onClose={onClose}>
      {body}
      {input}
    </Modal>
  );
}
