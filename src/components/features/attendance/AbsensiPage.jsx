'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/ui/Icon';
import DataTable from '@/components/crud/DataTable';
import { db, fetchAll } from '@/services/supabase';
import { IN_LABEL, OUT_LABEL, ROLE_LABEL, addDays, durasi, exportAbsensi, fmtDay, hhmm, shiftRange, todayStr } from '@/services/attendance';
import { toast } from '@/services/ui-events';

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
  const attendanceColumns = [
    { key: 'name', label: 'Nama', className: 'c-name', render: r => <><b>{r.users?.nama || '-'}</b><small>{r.users?.rfid_uid || ''}</small></> },
    { key: 'role', label: 'Peran', className: 'c-kelas', render: r => r.users?.role ? <span className="pill">{ROLE_LABEL[r.users.role] || r.users.role}</span> : '-' },
    { key: 'shift', label: 'Shift', className: 'c-nk', render: r => <>{r.shifts?.nama_shift || '-'}<small>{shiftRange(r.shifts)}</small></> },
    { key: 'checkin', label: 'Masuk', className: 'c-prog', render: r => <><span className="lbl">Masuk </span><b className="tm">{hhmm(r.checkin_at) || '-'}</b>{r.checkin_status && <span className={pillIn(r.checkin_status)}>{IN_LABEL[r.checkin_status]}</span>}</> },
    { key: 'checkout', label: 'Pulang', className: 'c-prog', render: r => r.checkout_at ? <><span className="lbl">Pulang </span><b className="tm">{hhmm(r.checkout_at)}</b>{r.checkout_status && <span className={pillOut(r.checkout_status)}>{OUT_LABEL[r.checkout_status]}</span>}</> : <span className="muted">Belum pulang</span> },
    { key: 'duration', label: 'Durasi', className: 'c-nk', render: r => durasi(r.checkin_at, r.checkout_at) || '-' },
  ];
  const absentColumns = [
    { key: 'nama', label: 'Nama', className: 'c-name', render: person => <b>{person.nama}</b> },
    { key: 'role', label: 'Peran', className: 'c-kelas', render: person => <span className="pill">{ROLE_LABEL[person.role] || person.role}</span> },
    { key: 'rfid_uid', label: 'UID kartu', className: 'c-nk', render: person => <small>{person.rfid_uid}</small> },
  ];

  return (
    <>
      <div className="head">
        <div>
          <h1>Laporan Absensi</h1>
          <p className="muted">
            {date ? fmtDay(date) : '…'}
            {updatedAt ? ` · diperbarui ${hhmm(updatedAt.toISOString())}` : ''}
          </p>
        </div>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Muat ulang" disabled={refreshing} onClick={() => load()}><Icon name="refresh" /></button>
          <button type="button" className="btn ghost" onClick={() => exportAbsensi(d.rows, date)}><Icon name="down" />Unduh Excel</button>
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

      <DataTable
        columns={tab === 'hadir' ? attendanceColumns : absentColumns}
        rows={tab === 'hadir' ? d.rows : d.absent}
        status={status}
        emptyMessage={tab === 'hadir'
          ? empty
            ? 'Belum ada data. Jika tabel sudah berisi tetapi tidak muncul di sini, jalankan supabase/attendance-policies.sql di Supabase SQL Editor.'
            : records.length
              ? 'Tidak ada absensi yang cocok dengan filter.'
              : 'Belum ada yang absen pada tanggal ini.'
          : people.length
            ? filtered ? 'Tidak ada yang cocok dengan filter.' : 'Semua pengguna aktif sudah absen.'
            : 'Belum ada pengguna aktif.'}
        wrapperClassName="card tbl-wrap"
        tableClassName="tbl att"
        loadingMessage="Memuat data…"
        errorMessage="Data tidak bisa dimuat. Periksa koneksi, lalu klik muat ulang."
      />
    </>
  );
}
