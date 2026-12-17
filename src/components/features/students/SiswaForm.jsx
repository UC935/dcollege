'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Autocomplete from '@/components/ui/Autocomplete';
import Icon from '@/components/ui/Icon';
import Modal from '@/components/ui/Modal';
import { db } from '@/services/supabase';
import { DRAFT_KEY, KELAS, TABLE } from '@/lib/constants';
import { fmtNum, fmtPhone, kelasOf, num, rupiah, tel } from '@/utils/format';
import { FEES, OPT, TEST } from '@/lib/student-config';
import { allowedTests, buildPayload, cleanPlans, emptyPlan, insta, plansOf, programList, schemaHint } from '@/utils/student-helpers';
import { toast } from '@/services/ui-events';

const TABS = [['siswa', 'Pelajar'], ['ortu', 'Orang tua'], ['program', 'Program & biaya'], ['kelas', 'Kelas & fasilitas']];
const PHONES = ['nomor_ponsel', 'nomor_ponsel_ayah', 'nomor_ponsel_ibu'];

const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

const emptyValues = () => ({
  nama_lengkap: '', nama_panggilan: '', jenis_kelamin: '', agama: '', tempat_lahir: '', tanggal_lahir: '', tinggi_badan: '', berat_badan: '',
  asal_sekolah: '', nomor_ponsel: '', instagram: '', rekomendasi: '', alamat_siswa: '',
  nama_ayah: '', pekerjaan_ayah: '', nomor_ponsel_ayah: '', pendidikan_terakhir_ayah: '',
  nama_ibu: '', pekerjaan_ibu: '', nomor_ponsel_ibu: '', pendidikan_terakhir_ibu: '',
  alamat_orangtua: '',
  no_registrasi: '', tanggal_pendaftaran: '', tingkat_kelas: '', pilihan_program_bimbel: '', program_bimbel_lainnya: '',
  ...Object.fromEntries(FEES.flatMap(([k]) => [['biaya_' + k, ''], ['ket_biaya_' + k, '']])),
  keterangan_program_bimbel: '', nama_kelas: '', sudah_fasilitas: false,
});

/* Nilai <select> yang tidak ada di daftar opsi dikosongkan (sama seperti perilaku select di form lama) */
function cleanSelects(v) {
  const only = (val, list) => (list.includes(val) ? val : '');
  v.jenis_kelamin = only(v.jenis_kelamin, OPT.jk);
  v.agama = only(v.agama, OPT.agama);
  v.pendidikan_terakhir_ayah = only(v.pendidikan_terakhir_ayah, OPT.edu);
  v.pendidikan_terakhir_ibu = only(v.pendidikan_terakhir_ibu, OPT.edu);
  v.tingkat_kelas = only(v.tingkat_kelas, KELAS);
  return v;
}
/* Rencana tes: "target" yang tidak ada di daftar tujuan jenis tes tsb dikosongkan */
const normPlan = p => {
  const x = { ...emptyPlan(), ...Object.fromEntries(Object.keys(emptyPlan()).map(k => [k, p?.[k] || ''])) };
  if (!(TEST[x.jenis]?.[1] || []).includes(x.target)) x.target = '';
  return x;
};
/* Program: nilai di luar daftar (data lama) tetap dipertahankan sebagai opsi "(di luar daftar)" */
function legacyProgram(v) {
  const pr = v.pilihan_program_bimbel;
  return pr && !programList(v.tingkat_kelas).includes(pr) && !pr.startsWith('LAINNYA:') ? pr : '';
}
function fixProgram(v) {
  const pr = v.pilihan_program_bimbel;
  if (pr.startsWith('LAINNYA:')) {
    v.program_bimbel_lainnya = pr.slice(8).trim();
    v.pilihan_program_bimbel = 'LAINNYA';
  }
  return v;
}

function initFrom(s) {
  const v = emptyValues();
  for (const k of Object.keys(v)) if (k !== 'sudah_fasilitas' && s[k] != null) v[k] = String(s[k]);
  v.sudah_fasilitas = !!s.sudah_fasilitas;
  v.tingkat_kelas = kelasOf(s);
  v.tanggal_pendaftaran = String(s.tanggal_pendaftaran || '').slice(0, 16);
  v.tanggal_lahir = String(s.tanggal_lahir || '').slice(0, 10);
  PHONES.forEach(n => (v[n] = fmtPhone(tel(s[n]))));
  v.pilihan_program_bimbel = s.pilihan_program_bimbel || '';
  cleanSelects(v);
  fixProgram(v);
  FEES.forEach(([k]) => {
    const x = s.rincian_biaya?.[k];
    v['biaya_' + k] = fmtNum(x?.jumlah);
    v['ket_biaya_' + k] = x?.keterangan || '';
  });
  return { v, plans: plansOf(s).map(normPlan), legacy: legacyProgram(v) };
}

function initFromDraft(d, autoDate) {
  const v = emptyValues();
  v.tanggal_pendaftaran = autoDate;
  for (const k of Object.keys(v)) if (k in d && k !== '__plans') v[k] = k === 'sudah_fasilitas' ? !!d[k] : String(d[k] ?? '');
  cleanSelects(v);
  fixProgram(v);
  return { v, plans: (d.__plans || []).map(normPlan), legacy: legacyProgram(v) };
}

const readDraft = () => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY));
  } catch {
    return null;
  }
};

/* Input nominal: tampil 1.500.000 saat mengetik dan posisi kursor tetap di tempat pengguna mengetik */
function MoneyInput({ value, onChange, ...rest }) {
  const ref = useRef(null);
  const caret = useRef(null);
  useLayoutEffect(() => {
    if (caret.current != null && ref.current && document.activeElement === ref.current) ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="Rp 0"
      value={value}
      onChange={e => {
        const el = e.target;
        const before = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
        const next = fmtNum(el.value.replace(/\D/g, '').slice(0, 12));
        let n = 0;
        let i = 0;
        for (; i < next.length && n < before; i++) if (/\d/.test(next[i])) n++;
        caret.current = i;
        onChange(next);
      }}
    />
  );
}

/* student = null → "Tambah pelajar" (dengan draf otomatis); student = objek → "Edit pelajar" */
export default function SiswaForm({ student, schools, kelasNames, onClose, onSaved, onDraftChange }) {
  const isNew = !student;
  const id = student?.id ?? null;
  const [autoDate] = useState(nowLocal);
  const [init] = useState(() => {
    if (student) return initFrom(student);
    const d = readDraft();
    return d ? { ...initFromDraft(d, autoDate), restored: true } : { v: { ...emptyValues(), tanggal_pendaftaran: autoDate }, plans: [], legacy: '' };
  });
  const [v, setV] = useState(init.v);
  const [plans, setPlans] = useState(init.plans);
  const [legacy, setLegacy] = useState(init.legacy);
  const [tab, setTab] = useState('siswa');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (init.restored) toast('Draf sebelumnya dipulihkan');
    if (isNew) nameRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* Draf: form "Tambah pelajar" tersimpan otomatis di localStorage pada setiap perubahan, jadi tetap ada
     setelah drawer ditutup, halaman dimuat ulang, atau pindah halaman. Hanya "Batal" (atau simpan berhasil) yang menghapusnya. */
  useEffect(() => {
    if (!isNew) return;
    const d = { ...v };
    const pl = cleanPlans(plans);
    if (pl.length) d.__plans = pl;
    if (d.tanggal_pendaftaran === autoDate) delete d.tanggal_pendaftaran; // tanggal bawaan yang tak diubah tidak ikut disimpan
    const filled = Object.values(d).some(x => x !== '' && x !== false);
    try {
      filled ? localStorage.setItem(DRAFT_KEY, JSON.stringify(d)) : localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* penyimpanan penuh/diblokir: form tetap berfungsi */
    }
    onDraftChange?.();
  }, [v, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    onDraftChange?.();
  };

  const set = (name, value) => setV(p => ({ ...p, [name]: value }));
  const on = name => e => set(name, e.target.value);
  const onPhone = name => e => set(name, fmtPhone(e.target.value));

  const kelas = v.tingkat_kelas;
  const allowed = allowedTests(kelas);
  const progs = programList(kelas);
  const usedTests = plans.map(p => p.jenis).filter(Boolean);
  const canAddPlan = allowed.some(k => !usedTests.includes(k));
  const total = FEES.reduce((a, [k]) => a + num(v['biaya_' + k]), 0);

  /* Tingkat Kelas berubah: saring ulang program dan buang rencana tes yang tidak sesuai kelas ini */
  function kelasChanged(next) {
    const before = cleanPlans(plans);
    const keep = before.filter(p => allowedTests(next).includes(p.jenis)).map(normPlan);
    const prog = v.pilihan_program_bimbel;
    setV(p => ({ ...p, tingkat_kelas: next, pilihan_program_bimbel: programList(next).includes(prog) ? prog : '' }));
    setLegacy('');
    setPlans(keep);
    if (keep.length < before.length) toast('Rencana tes yang tidak sesuai tingkat kelas dihapus');
  }
  const setPlan = (i, patch) => setPlans(ps => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const p = buildPayload(v, plans);
      const { error } = await (id != null ? db.from(TABLE).update(p).eq('id', id) : db.from(TABLE).insert(p));
      if (error) throw error;
      if (isNew) clearDraft();
      toast(id != null ? 'Perubahan disimpan' : 'Pelajar ditambahkan');
      await onSaved(id);
    } catch (err) {
      toast(schemaHint(err), 'err');
      setSaving(false);
    }
  }

  const cancel = () => {
    if (isNew) clearDraft(); // Batal = buang draf sepenuhnya
    onClose();
  };

  /* ---- potongan form ---- */
  const txt = (name, label, o = {}) => (
    <label className={o.full ? 'full' : undefined}>
      {label}{o.req ? ' *' : ''}
      <input
        ref={name === 'nama_lengkap' ? nameRef : undefined}
        name={name}
        type={o.type || 'text'}
        value={v[name]}
        onChange={o.type === 'tel' ? onPhone(name) : on(name)}
        required={o.req}
        placeholder={o.ph}
        min={o.min}
        step={o.step}
        inputMode={o.type === 'tel' ? 'tel' : undefined}
      />
    </label>
  );
  const sel = (name, label, list, onCh) => (
    <label>
      {label}
      <select name={name} value={v[name]} onChange={onCh || on(name)}>
        <option value="">Pilih</option>
        {list.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
    </label>
  );
  const area = (name, label) => (
    <label className="full">
      {label}
      <textarea name={name} rows={2} value={v[name]} onChange={on(name)} />
    </label>
  );
  const parent = (p, l) => (
    <>
      {txt(`nama_${p}`, `Nama ${l}`)}
      {txt(`pekerjaan_${p}`, `Pekerjaan ${l}`)}
      {txt(`nomor_ponsel_${p}`, `Nomor ponsel ${l}`, { type: 'tel', ph: '0812-3456-7890' })}
      {sel(`pendidikan_terakhir_${p}`, `Pendidikan terakhir ${l}`, OPT.edu)}
    </>
  );

  return (
    <Modal className="drawer" onClose={onClose}>
      <form
        className="df"
        onSubmit={submit}
        onInvalid={e => {
          // lompat ke tab yang berisi kolom bermasalah (flushSync: panel harus terlihat sebelum browser memfokuskannya)
          const t = e.target.closest('[data-tab]')?.dataset.tab;
          if (t) flushSync(() => setTab(t));
        }}
      >
        <header className="dh">
          <h2>{isNew ? 'Tambah pelajar' : 'Edit pelajar'}</h2>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="tabs">
          {TABS.map(([t, l]) => (
            <button key={t} type="button" className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{l}</button>
          ))}
        </div>
        <div className="db">
          <div data-tab="siswa" hidden={tab !== 'siswa'}>
            <div className="fg">
              {txt('nama_lengkap', 'Nama lengkap', { req: true, full: true })}
              {txt('nama_panggilan', 'Nama panggilan')}
              {sel('jenis_kelamin', 'Jenis kelamin', OPT.jk)}
              {sel('agama', 'Agama', OPT.agama)}
              {txt('tempat_lahir', 'Tempat lahir')}
              {txt('tanggal_lahir', 'Tanggal lahir', { type: 'date' })}
              {txt('tinggi_badan', 'Tinggi (cm)', { type: 'number', min: 1, step: 0.1 })}
              {txt('berat_badan', 'Berat (kg)', { type: 'number', min: 1, step: 0.1 })}
              <label>
                Asal sekolah
                <Autocomplete name="asal_sekolah" value={v.asal_sekolah} onChange={x => set('asal_sekolah', x)} getList={() => schools} />
              </label>
              {txt('nomor_ponsel', 'Nomor ponsel', { type: 'tel', ph: '0812-3456-7890' })}
              <label>
                Instagram
                <input
                  name="instagram"
                  value={v.instagram}
                  placeholder="@username"
                  onChange={on('instagram')}
                  onBlur={e => {
                    try {
                      set('instagram', insta(e.target.value));
                    } catch (err) {
                      toast(err.message, 'err');
                    }
                  }}
                />
              </label>
              {txt('rekomendasi', 'Rekomendasi')}
              {area('alamat_siswa', 'Alamat')}
            </div>
          </div>

          <div data-tab="ortu" hidden={tab !== 'ortu'}>
            <div className="fg">
              {parent('ayah', 'ayah')}
              {parent('ibu', 'ibu')}
              {area('alamat_orangtua', 'Alamat orang tua')}
            </div>
          </div>

          <div data-tab="program" hidden={tab !== 'program'}>
            <div className="fg">
              {txt('no_registrasi', 'No. Registrasi')}
              {txt('tanggal_pendaftaran', 'Tanggal pendaftaran', { type: 'datetime-local' })}
              {sel('tingkat_kelas', 'Tingkat Kelas', KELAS, e => kelasChanged(e.target.value))}
              <label>
                Program
                <select name="pilihan_program_bimbel" value={v.pilihan_program_bimbel} onChange={on('pilihan_program_bimbel')}>
                  <option value="">Pilih</option>
                  {progs.map(x => <option key={x} value={x}>{x}</option>)}
                  {legacy && <option value={legacy}>{legacy} (di luar daftar)</option>}
                </select>
              </label>
              <label hidden={v.pilihan_program_bimbel !== 'LAINNYA'}>
                Nama program lainnya
                <input name="program_bimbel_lainnya" value={v.program_bimbel_lainnya} onChange={on('program_bimbel_lainnya')} />
              </label>

              <div className="full sect" hidden={!allowed.length}>
                <h4>Rencana tes</h4>
                <div>
                  {plans.map((p, i) => {
                    const keys = p.jenis && !allowed.includes(p.jenis) ? [...allowed, p.jenis] : allowed;
                    return (
                      <div className="plan" key={i}>
                        <div className="plan-h">
                          <span>Rencana tes {i + 1}</span>
                          <button type="button" className="icon-btn danger" title="Hapus rencana tes" aria-label="Hapus rencana tes" onClick={() => setPlans(ps => ps.filter((_, j) => j !== i))}>
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                        <div className="fg">
                          <label>
                            Jenis tes
                            <select value={p.jenis} onChange={e => setPlan(i, { jenis: e.target.value, target: '' })}>
                              <option value="">Pilih jenis tes</option>
                              {keys.map(k => (
                                <option key={k} value={k} disabled={k !== p.jenis && usedTests.includes(k)}>{TEST[k]?.[0] || k}</option>
                              ))}
                            </select>
                          </label>
                          <label hidden={!p.jenis || p.jenis === 'PTN'}>
                            Tujuan
                            <select value={p.target} onChange={e => setPlan(i, { target: e.target.value })}>
                              <option value="">Pilih tujuan</option>
                              {(TEST[p.jenis]?.[1] || []).map(x => <option key={x} value={x}>{x}</option>)}
                            </select>
                          </label>
                          <label hidden={!(p.jenis && p.jenis !== 'PTN' && p.target === 'LAINNYA')}>
                            Lainnya (sebutkan)
                            <input value={p.lainnya} onChange={e => setPlan(i, { lainnya: e.target.value })} />
                          </label>
                          <label hidden={p.jenis !== 'PTN'}>
                            PTN pilihan 1
                            <input value={p.pilihan1} onChange={e => setPlan(i, { pilihan1: e.target.value })} />
                          </label>
                          <label hidden={p.jenis !== 'PTN'}>
                            PTN pilihan 2
                            <input value={p.pilihan2} onChange={e => setPlan(i, { pilihan2: e.target.value })} />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button type="button" className="btn ghost" hidden={!canAddPlan} onClick={() => setPlans(ps => [...ps, emptyPlan()])}>
                  <Icon name="plus" size={16} />Tambah rencana tes
                </button>
              </div>

              <div className="full sect">
                <h4>Rincian biaya</h4>
                {FEES.map(([k, l]) => (
                  <div className="fee" key={k}>
                    <span>{l}</span>
                    <MoneyInput name={'biaya_' + k} value={v['biaya_' + k]} onChange={x => set('biaya_' + k, x)} />
                    <input name={'ket_biaya_' + k} placeholder="Keterangan" value={v['ket_biaya_' + k]} onChange={on('ket_biaya_' + k)} />
                  </div>
                ))}
                <div className="fee total">
                  <span>Total</span>
                  <output>{rupiah(total)}</output>
                </div>
              </div>
              {area('keterangan_program_bimbel', 'Keterangan program & fasilitas')}
            </div>
          </div>

          <div data-tab="kelas" hidden={tab !== 'kelas'}>
            <div className="fg">
              <label className="full">
                Nama Kelas
                <Autocomplete name="nama_kelas" value={v.nama_kelas} onChange={x => set('nama_kelas', x)} getList={() => kelasNames} />
              </label>
              <label className="chk full">
                <input name="sudah_fasilitas" type="checkbox" checked={v.sudah_fasilitas} onChange={e => set('sudah_fasilitas', e.target.checked)} />
                Sudah Mendapatkan Fasilitas
              </label>
            </div>
          </div>
        </div>
        <footer className="dfoot">
          <small className="hint" hidden={!isNew}>Draf tersimpan otomatis</small>
          <button type="button" className="btn ghost" onClick={cancel}>Batal</button>
          <button className="btn" disabled={saving}>Simpan</button>
        </footer>
      </form>
    </Modal>
  );
}
