'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '@/components/ui/Icon';
import Modal from '@/components/ui/Modal';
import { db, fetchAll } from '@/services/supabase';
import { ask, toast } from '@/services/ui-events';
import { OPT } from '@/lib/student-config';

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
  const [viewing, setViewing] = useState(null);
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
            ? 'id,nama,role,kode_pengajar,nomor_identitas,jenis_kelamin,tanggal_lahir,email,nomor_ponsel,alamat,pendidikan_terakhir,tanggal_mulai,mata_pelajaran,rfid_uid,active'
            : 'id,nama,role,nomor_identitas,jenis_kelamin,tanggal_lahir,email,nomor_ponsel,alamat,pendidikan_terakhir,tanggal_mulai,posisi,unit_kerja,rfid_uid,active',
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
        p.nomor_identitas,
        p.jenis_kelamin,
        p.tanggal_lahir,
        p.email,
        p.nomor_ponsel,
        p.alamat,
        p.pendidikan_terakhir,
        p.tanggal_mulai,
        p.posisi,
        p.unit_kerja,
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
    const mataPelajaran = form.getAll('mata_pelajaran').map(String);
    const payload = {
      nama,
      role,
      active: form.get('active') === 'true',
      nomor_identitas: String(form.get('nomor_identitas') || '').trim() || null,
      jenis_kelamin: String(form.get('jenis_kelamin') || '').trim() || null,
      tanggal_lahir: String(form.get('tanggal_lahir') || '') || null,
      email: String(form.get('email') || '').trim().toLowerCase() || null,
      nomor_ponsel: String(form.get('nomor_ponsel') || '').trim() || null,
      alamat: String(form.get('alamat') || '').trim() || null,
      pendidikan_terakhir: String(form.get('pendidikan_terakhir') || '').trim() || null,
      tanggal_mulai: String(form.get('tanggal_mulai') || '') || null,
      ...(role === 'pengajar'
        ? {
            kode_pengajar: String(form.get('kode_pengajar') || '').trim() || null,
            mata_pelajaran: mataPelajaran,
          }
        : {
            posisi: String(form.get('posisi') || '').trim() || null,
            unit_kerja: String(form.get('unit_kerja') || '').trim() || null,
          }),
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

  async function remove(person) {
    if (!(await ask(`Hapus ${person.nama}? Data akan dinonaktifkan agar riwayat absensinya tetap tersimpan.`))) return;
    const { error } = await db.from('users').update({ active: false }).eq('id', person.id);
    if (error) return toast(error.message, 'err');
    setViewing(null);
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
            placeholder="Cari nama, identitas, kontak, atau detail pekerjaan…"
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
              <th>NIK / Identitas</th>
              <th>Jenis Kelamin</th>
              <th>Tanggal Lahir</th>
              <th>Email</th>
              <th>No. Ponsel</th>
              <th>Alamat</th>
              <th>Pendidikan</th>
              <th>Tanggal Mulai</th>
              <th>{role === 'pengajar' ? 'Mata Pelajaran yang Diajar' : 'Posisi'}</th>
              {role === 'karyawan' && <th>Unit Kerja</th>}
              <th>Data Kartu</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {status === 'error' ? (
              <tr><td colSpan={13} className="empty">Data tidak bisa dimuat. Periksa koneksi dan jalankan migrasi `supabase/people-schema.sql`, lalu klik muat ulang.</td></tr>
            ) : status === 'loading' ? (
              <tr><td colSpan={13} className="empty">Memuat data…</td></tr>
            ) : rows.length ? (
              rows.map(person => (
                <tr
                  key={person.id}
                  data-id={person.id}
                  tabIndex={0}
                  onClick={() => setViewing(person)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && event.target === event.currentTarget) setViewing(person);
                  }}
                >
                  <td className="c-name"><b>{person.nama || '-'}</b></td>
                  {role === 'pengajar' && <td className="c-nk">{person.kode_pengajar || '-'}</td>}
                  <td>{person.nomor_identitas || '-'}</td>
                  <td>{person.jenis_kelamin || '-'}</td>
                  <td>{person.tanggal_lahir || '-'}</td>
                  <td>{person.email || '-'}</td>
                  <td className="c-nk">{person.nomor_ponsel || '-'}</td>
                  <td>{person.alamat || '-'}</td>
                  <td>{person.pendidikan_terakhir || '-'}</td>
                  <td>{person.tanggal_mulai || '-'}</td>
                  <td>{role === 'pengajar' ? (person.mata_pelajaran || []).join(', ') || '-' : person.posisi || '-'}</td>
                  {role === 'karyawan' && <td>{person.unit_kerja || '-'}</td>}
                  <td>{person.rfid_uid ? <><small>{person.rfid_uid}</small><small className={person.active ? 'pill ok' : 'pill bad'}>{person.active ? 'Aktif' : 'Nonaktif'}</small></> : <span className="muted">Belum terdaftar</span>}</td>
                  <td className="c-kelas">
                    <span className={person.active ? 'pill ok' : 'pill bad'}>{person.active ? 'Aktif' : 'Tidak aktif'}</span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={13} className="empty">
                  {people.length ? `Tidak ada ${title.toLowerCase()} yang cocok.` : `Belum ada ${title.toLowerCase()}. Klik “Tambah ${title.toLowerCase()}” untuk memulai.`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {viewing && (
        <Modal className="drawer" label={`Detail ${title.toLowerCase()}`} onClose={() => setViewing(null)}>
          <div className="df">
            <header className="dh">
              <div className="vh">
                <span className="av lg">{(viewing.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
                <div>
                  <h2>{viewing.nama || '-'}</h2>
                  <small>{title}</small>
                </div>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup" onClick={() => setViewing(null)}><Icon name="x" /></button>
            </header>
            <div className="db">
              <section className="vsec">
                <h3>Data {title.toLowerCase()}</h3>
                <dl className="kv">
                  {role === 'pengajar' && <div><dt>Kode pengajar</dt><dd>{viewing.kode_pengajar || <span className="muted">-</span>}</dd></div>}
                  <div><dt>NIK / nomor identitas</dt><dd>{viewing.nomor_identitas || <span className="muted">-</span>}</dd></div>
                  <div><dt>Jenis kelamin</dt><dd>{viewing.jenis_kelamin || <span className="muted">-</span>}</dd></div>
                  <div><dt>Tanggal lahir</dt><dd>{viewing.tanggal_lahir || <span className="muted">-</span>}</dd></div>
                  <div><dt>Email</dt><dd>{viewing.email || <span className="muted">-</span>}</dd></div>
                  <div><dt>No. ponsel</dt><dd>{viewing.nomor_ponsel || <span className="muted">-</span>}</dd></div>
                  <div><dt>Pendidikan terakhir</dt><dd>{viewing.pendidikan_terakhir || <span className="muted">-</span>}</dd></div>
                  <div><dt>Tanggal mulai bekerja</dt><dd>{viewing.tanggal_mulai || <span className="muted">-</span>}</dd></div>
                  <div><dt>Data kartu</dt><dd>{viewing.rfid_uid ? <>{viewing.rfid_uid} · {viewing.active ? 'Aktif' : 'Nonaktif'}</> : <span className="muted">Belum terdaftar</span>}</dd></div>
                  {role === 'pengajar' ? (
                    <div className="w"><dt>Mata pelajaran</dt><dd>{viewing.mata_pelajaran?.join(', ') || <span className="muted">-</span>}</dd></div>
                  ) : (
                    <>
                      <div><dt>Posisi / jabatan</dt><dd>{viewing.posisi || <span className="muted">-</span>}</dd></div>
                      <div><dt>Unit kerja</dt><dd>{viewing.unit_kerja || <span className="muted">-</span>}</dd></div>
                    </>
                  )}
                  <div className="w"><dt>Alamat</dt><dd>{viewing.alamat || <span className="muted">-</span>}</dd></div>
                  <div><dt>Status</dt><dd><span className={viewing.active ? 'pill ok' : 'pill bad'}>{viewing.active ? 'Aktif' : 'Tidak aktif'}</span></dd></div>
                </dl>
              </section>
            </div>
            <footer className="dfoot">
              <button type="button" className="btn ghost del" onClick={() => remove(viewing)}><Icon name="trash" size={16} />Hapus</button>
              <button type="button" className="btn" onClick={() => {
                const person = viewing;
                setViewing(null);
                setEditing(person);
              }}><Icon name="edit" size={16} />Edit</button>
            </footer>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal className="drawer" label={`${editing.id ? 'Edit' : 'Tambah'} ${title.toLowerCase()}`} onClose={() => !saving && setEditing(null)}>
          <form className="df" onSubmit={submit} key={editing.id || 'new'}>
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
                  NIK / nomor identitas
                  <input name="nomor_identitas" defaultValue={editing.nomor_identitas || ''} disabled={saving} />
                </label>
                <label>
                  Jenis kelamin
                  <select name="jenis_kelamin" defaultValue={editing.jenis_kelamin || ''} disabled={saving}>
                    <option value="">Pilih jenis kelamin</option>
                    {OPT.jk.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>
                  Tanggal lahir
                  <input name="tanggal_lahir" type="date" defaultValue={String(editing.tanggal_lahir || '').slice(0, 10)} disabled={saving} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" defaultValue={editing.email || ''} placeholder="nama@email.com" disabled={saving} />
                </label>
                <label>
                  No. ponsel
                  <input name="nomor_ponsel" type="tel" defaultValue={editing.nomor_ponsel || ''} placeholder="08xx…" disabled={saving} />
                </label>
                <label>
                  Pendidikan terakhir
                  <select name="pendidikan_terakhir" defaultValue={editing.pendidikan_terakhir || ''} disabled={saving}>
                    <option value="">Pilih pendidikan</option>
                    {OPT.edu.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>
                  Tanggal mulai bekerja
                  <input name="tanggal_mulai" type="date" defaultValue={String(editing.tanggal_mulai || '').slice(0, 10)} disabled={saving} />
                </label>
                <label>
                  Status
                  <select name="active" defaultValue={editing.id ? String(!!editing.active) : 'true'} disabled={saving}>
                    <option value="true">Aktif</option>
                    <option value="false">Tidak aktif</option>
                  </select>
                </label>
                <label className="full">
                  Alamat
                  <textarea name="alamat" rows={3} defaultValue={editing.alamat || ''} disabled={saving} />
                </label>
                {role === 'pengajar' ? (
                  <fieldset className="full subject-picker" disabled={saving} aria-describedby="subjects-hint">
                    <legend>Mata pelajaran yang diajar</legend>
                    <p id="subjects-hint" className="muted">Centang semua mata pelajaran yang diajar.</p>
                    <div className="subject-options">
                      {SUBJECTS.map(subject => (
                        <label key={subject}>
                          <input name="mata_pelajaran" type="checkbox" value={subject} defaultChecked={(editing.mata_pelajaran || []).includes(subject)} />
                          {subject}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <>
                    <label>
                      Posisi / jabatan
                      <input name="posisi" defaultValue={editing.posisi || ''} disabled={saving} />
                    </label>
                    <label>
                      Unit kerja
                      <input name="unit_kerja" defaultValue={editing.unit_kerja || ''} disabled={saving} />
                    </label>
                  </>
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
