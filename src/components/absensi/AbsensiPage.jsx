'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Icon from '../Icon';
import RfidEnrollment from './RfidEnrollment';
import RfidCards from './RfidCards';
import { db, fetchAll } from '@/lib/supabase';
import { IN_LABEL, OUT_LABEL, ROLE_LABEL, addDays, durasi, exportAbsensi, fmtDay, hhmm, shiftRange, todayStr } from '@/lib/attendance';
import { toast } from '@/lib/ui';

const SELECT =
  'id,user_id,shift_id,date,checkin_at,checkin_status,checkout_at,checkout_status,users(id,nama,role,rfid_uid),shifts(id,nama_shift,start_time,end_time)';
const ROLES = [['all', 'Semua'], ['siswa', 'Pelajar'], ['pengajar', 'Pengajar'], ['karyawan', 'Karyawan']];
const POLL_MS = 15_000; // muat ulang otomatis saat melihat hari ini

const pillIn = s => (s === 'late' ? 'pill warn' : 'pill ok');
const pillOut = s => (s === 'late' ? 'pill warn' : 'pill ok');
const lastActivity = r => new Date(r.checkout_at || r.checkin_at || 0).getTime();

export default function AbsensiPage() {
  const searchParams = useSearchParams();
  const [date, setDate] = useState(''); // diisi setelah mount agar tidak beda dengan hasil server
  const [records, setRecords] = useState([]);
  const [people, setPeople] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [tab, setTab] = useState('hadir'); // hadir | belum
  const [role, setRole] = useState('all');
  const [shift, setShift] = useState('all');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [rfidOpen, setRfidOpen] = useState(false);
  const [rfidRefreshToken, setRfidRefreshToken] = useState(0);
  const seq = useRef(0);

  useEffect(() => setDate(todayStr()), []);
  useEffect(() => {
    const roleParam = searchParams.get('role');
    if (['siswa', 'pengajar', 'karyawan'].includes(roleParam)) setRole(roleParam);
  }, [searchParams]);
  useEffect(() => {
    const t = setTimeout(() => setQ(qInput), 200);
    return () => clearTimeout(t);
  }, [qInput]);

  const load = useCallback(
    async (silent = false) => {
      if (!date) return;
      const id = ++seq.current;
      if (!silent) setRefreshing(true);
      const [att, usr, shf] = await Promise.all([
        fetchAll(() => db.from('attendances').select(SELECT).eq('date', date).order('checkin_at', { ascending: false }).order('id')),
        fetchAll(() => db.from('users').select('id,nama,role,rfid_uid').eq('active', true).order('nama').order('id')),
        db.from('shifts').select('id,nama_shift,start_time,end_time').order('start_time'),
      ]);
      if (id !== seq.current) return; // ada permintaan yang lebih baru
      setRefreshing(false);
      const err = att.error || usr.error || shf.error;
      if (err) {
        if (!silent) toast('Gagal memuat absensi: ' + err.message, 'err');
        setStatus(s => (s === 'ready' ? s : 'error'));
        return;
      }
      setRecords(att.data);
      setPeople(usr.data);
      setShifts(shf.data || []);
      setUpdatedAt(new Date());
      setStatus('ready');
    },
    [date],
  );
  const refreshAfterRfid = useCallback(() => {
    setRfidRefreshToken(value => value + 1);
    return load();
  }, [load]);
  const refreshAttendance = useCallback(() => load(), [load]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!date || date !== todayStr()) return;
    const t = setInterval(() => {
      if (!document.hidden) load(true);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [date, load]);

  const d = useMemo(() => {
    const present = new Set(records.map(r => r.user_id));
    const ql = q.trim().toLowerCase();
    const match = u => (role === 'all' || u?.role === role) && (!ql || `${u?.nama ?? ''} ${u?.rfid_uid ?? ''}`.toLowerCase().includes(ql));
    return {
      stats: [
        ['Hadir', present.size, 'orang sudah tap'],
        ['Tepat waktu', records.filter(r => r.checkin_status === 'ontime').length, 'check-in'],
        ['Terlambat', records.filter(r => r.checkin_status === 'late').length, 'check-in'],
        ['Belum pulang', records.filter(r => r.checkin_at && !r.checkout_at).length, 'belum tap pulang'],
        ['Belum hadir', people.filter(p => !present.has(p.id)).length, 'pengguna aktif'],
      ],
      rows: records.filter(r => match(r.users) && (shift === 'all' || r.shift_id === shift)).sort((a, b) => lastActivity(b) - lastActivity(a)),
      absent: people.filter(p => !present.has(p.id) && match(p)),
    };
  }, [records, people, role, shift, q]);

  const isToday = date === todayStr();
  const empty = status === 'ready' && !records.length && !people.length && !shifts.length;
  const reset = () => {
    setQInput('');
    setQ('');
    setRole('all');
    setShift('all');
  };
  const filtered = qInput || role !== 'all' || shift !== 'all';

  return (
    <>
      <div className="head">
        <div>
          <h1>Absensi</h1>
          <p className="muted">
            {date ? fmtDay(date) : '…'}
            {updatedAt ? ` · diperbarui ${hhmm(updatedAt.toISOString())}` : ''}
          </p>
        </div>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={() => load()}><Icon name="refresh" /></button>
          <button type="button" className="btn ghost" onClick={() => exportAbsensi(d.rows, date)}><Icon name="down" />Unduh Excel</button>
          <button type="button" className="btn" onClick={() => setRfidOpen(true)}><Icon name="plus" />Tambah kartu RFID</button>
        </div>
      </div>

      <section className="stats" aria-label="Ringkasan absensi">
        {status === 'ready'
          ? d.stats.map(([l, v, n]) => (
              <div className="card stat" key={l}>
                <span>{l}</span>
                <b>{v}</b>
                <small>{n}</small>
              </div>
            ))
          : status === 'loading' && [0, 1, 2, 3, 4].map(i => <div className="card skel" key={i} />)}
      </section>

      <RfidCards query={q} refreshToken={rfidRefreshToken} onChanged={refreshAttendance} />

      <div className="toolbar">
        <div className="att-date">
          <button type="button" className="icon-btn" aria-label="Hari sebelumnya" disabled={!date} onClick={() => setDate(addDays(date, -1))}><Icon name="left" /></button>
          <input type="date" aria-label="Tanggal" value={date} onChange={e => e.target.value && setDate(e.target.value)} />
          <button type="button" className="icon-btn" aria-label="Hari berikutnya" disabled={!date || isToday} onClick={() => setDate(addDays(date, 1))}><Icon name="right" /></button>
          {!isToday && <button type="button" className="btn ghost" onClick={() => setDate(todayStr())}>Hari ini</button>}
        </div>
        <div className="search">
          <Icon name="search" />
          <input type="search" placeholder="Cari nama atau UID kartu…" aria-label="Cari" value={qInput} onChange={e => setQInput(e.target.value)} />
        </div>
      </div>

      <div className="toolbar">
        <div className="seg" role="group" aria-label="Tampilan">
          <button type="button" className={tab === 'hadir' ? 'on' : undefined} aria-pressed={tab === 'hadir'} onClick={() => setTab('hadir')}>Sudah absen</button>
          <button type="button" className={tab === 'belum' ? 'on' : undefined} aria-pressed={tab === 'belum'} onClick={() => setTab('belum')}>Belum hadir</button>
        </div>
        <div className="seg" role="group" aria-label="Peran">
          {ROLES.map(([k, l]) => (
            <button key={k} type="button" className={role === k ? 'on' : undefined} aria-pressed={role === k} onClick={() => setRole(k)}>{l}</button>
          ))}
        </div>
        {tab === 'hadir' && (
          <select className="att-shift" aria-label="Shift" value={shift} onChange={e => setShift(e.target.value)}>
            <option value="all">Semua shift</option>
            {shifts.map(s => (
              <option key={s.id} value={s.id}>{s.nama_shift} ({shiftRange(s)})</option>
            ))}
          </select>
        )}
        {filtered ? <button type="button" className="btn ghost" onClick={reset}>Reset</button> : null}
      </div>

      <div className="card tbl-wrap">
        {tab === 'hadir' ? (
          <table className="tbl att">
            <thead>
              <tr><th>Nama</th><th>Peran</th><th>Shift</th><th>Masuk</th><th>Pulang</th><th>Durasi</th></tr>
            </thead>
            <tbody>
              {status === 'error' ? (
                <tr><td colSpan={6} className="empty">Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
              ) : status === 'loading' ? (
                <tr><td colSpan={6} className="empty">Memuat data…</td></tr>
              ) : d.rows.length ? (
                d.rows.map(r => (
                  <tr key={r.id} data-id={r.id}>
                    <td className="c-name">
                      <b>{r.users?.nama || '-'}</b>
                      <small>{r.users?.rfid_uid || ''}</small>
                    </td>
                    <td className="c-kelas">{r.users?.role ? <span className="pill">{ROLE_LABEL[r.users.role] || r.users.role}</span> : '-'}</td>
                    <td className="c-nk">
                      {r.shifts?.nama_shift || '-'}
                      <small>{shiftRange(r.shifts)}</small>
                    </td>
                    <td className="c-prog">
                      <span className="lbl">Masuk </span>
                      <b className="tm">{hhmm(r.checkin_at) || '-'}</b>
                      {r.checkin_status && <span className={pillIn(r.checkin_status)}>{IN_LABEL[r.checkin_status]}</span>}
                    </td>
                    <td className="c-prog">
                      <span className="lbl">Pulang </span>
                      {r.checkout_at ? (
                        <>
                          <b className="tm">{hhmm(r.checkout_at)}</b>
                          {r.checkout_status && <span className={pillOut(r.checkout_status)}>{OUT_LABEL[r.checkout_status]}</span>}
                        </>
                      ) : (
                        <span className="muted">Belum pulang</span>
                      )}
                    </td>
                    <td className="c-nk">{durasi(r.checkin_at, r.checkout_at) || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    {empty
                      ? 'Belum ada data. Jika tabel sudah berisi tetapi tidak muncul di sini, jalankan supabase/attendance-policies.sql di Supabase SQL Editor.'
                      : records.length
                        ? 'Tidak ada absensi yang cocok dengan filter.'
                        : 'Belum ada yang absen pada tanggal ini.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="tbl att">
            <thead>
              <tr><th>Nama</th><th>Peran</th><th>UID kartu</th></tr>
            </thead>
            <tbody>
              {status === 'error' ? (
                <tr><td colSpan={3} className="empty">Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang.</td></tr>
              ) : status === 'loading' ? (
                <tr><td colSpan={3} className="empty">Memuat data…</td></tr>
              ) : d.absent.length ? (
                d.absent.map(p => (
                  <tr key={p.id} data-id={p.id}>
                    <td className="c-name"><b>{p.nama}</b></td>
                    <td className="c-kelas"><span className="pill">{ROLE_LABEL[p.role] || p.role}</span></td>
                    <td className="c-nk"><small>{p.rfid_uid}</small></td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={3} className="empty">{people.length ? (filtered ? 'Tidak ada yang cocok dengan filter.' : 'Semua pengguna aktif sudah absen.') : 'Belum ada pengguna aktif.'}</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {rfidOpen && (
        <RfidEnrollment
          onClose={() => setRfidOpen(false)}
          onDone={refreshAfterRfid}
        />
      )}
    </>
  );
}
