'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import { db, fetchAll } from '@/lib/supabase';
import { KELAS, NAV, TABLE } from '@/lib/constants';
import { fmtDate, kelasOf, rupiah } from '@/lib/format';
import { hhmm, IN_LABEL, ROLE_LABEL, todayStr } from '@/lib/attendance';
import { toast } from '@/lib/ui';

const ym = d => d.getFullYear() * 12 + d.getMonth();
const countBy = (list, fn) =>
  list.reduce((m, s) => {
    const k = fn(s);
    if (k) m[k] = (m[k] || 0) + 1;
    return m;
  }, {});
const fmt = (d, o) => d.toLocaleDateString('id-ID', o);

function HBars({ rows }) {
  const max = Math.max(...rows.map(r => r[1]), 1);
  if (!rows.length) return <p className="muted">Belum ada data.</p>;
  return rows.map(([l, n]) => (
    <div className="hb" key={l}>
      <span title={l}>{l}</span>
      <i><u style={{ width: `${(n / max) * 100}%` }} /></i>
      <b>{n}</b>
    </div>
  ));
}

/* Rentang grafik pendaftaran: hari (30 hari), bulan (12 bulan), tahun (seluruh data). */
function makeBuckets(mode, dates) {
  const t = new Date();
  if (mode === 'day') {
    const list = Array.from({ length: 30 }, (_, i) => new Date(t.getFullYear(), t.getMonth(), t.getDate() - 29 + i));
    const key = d => d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    return {
      keyOf: key,
      range: `${fmt(list[0], { day: 'numeric', month: 'short' })} – ${fmt(list[29], { day: 'numeric', month: 'short', year: 'numeric' })}`,
      items: list.map((d, i) => ({ key: key(d), label: i % 5 === 4 || i === 29 ? String(d.getDate()) : '', full: fmt(d, { day: 'numeric', month: 'long', year: 'numeric' }) })),
    };
  }
  if (mode === 'month') {
    const list = Array.from({ length: 12 }, (_, i) => new Date(t.getFullYear(), t.getMonth() - 11 + i, 1));
    return {
      keyOf: d => ym(d),
      range: `${fmt(list[0], { month: 'short', year: 'numeric' })} – ${fmt(list[11], { month: 'short', year: 'numeric' })}`,
      items: list.map(d => ({ key: ym(d), label: fmt(d, { month: 'short' }), full: fmt(d, { month: 'long', year: 'numeric' }) })),
    };
  }
  const y = t.getFullYear();
  const from = dates.length ? Math.min(y, ...dates.map(d => d.getFullYear())) : y;
  return {
    keyOf: d => d.getFullYear(),
    range: from === y ? String(y) : `${from} – ${y}`,
    items: Array.from({ length: y - from + 1 }, (_, i) => ({ key: from + i, label: String(from + i), full: String(from + i) })),
  };
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState(null);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [attendance, setAttendance] = useState(null);
  const [attendanceFailed, setAttendanceFailed] = useState(false);
  const [mode, setMode] = useState('month');
  const [today, setToday] = useState('');

  useEffect(() => {
    setToday(new Date(`${todayStr()}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
    let alive = true;
    (async () => {
      const [students, roster, dailyAttendance] = await Promise.all([
        fetchAll(() =>
          db
            .from(TABLE)
            .select('id,nama_lengkap,tingkat_kelas,tingkat_kelas_label,pilihan_program_bimbel,tanggal_pendaftaran,rincian_biaya,nomor_ponsel,nomor_ponsel_ayah,nomor_ponsel_ibu')
            .is('deleted_at', null)
            .order('id', { ascending: false }),
        ),
        fetchAll(() =>
          db
            .from('users')
            .select('id,nama,role,active,kode_pengajar,posisi,unit_kerja,mata_pelajaran')
            .in('role', ['siswa', 'pengajar', 'karyawan'])
            .order('nama')
            .order('id'),
        ),
        fetchAll(() =>
          db
            .from('attendances')
            .select('id,user_id,checkin_at,checkin_status,checkout_at,checkout_status,users(nama,role),shifts(nama_shift)')
            .eq('date', todayStr())
            .order('checkin_at', { ascending: false })
            .order('id'),
        ),
      ]);
      if (!alive) return;
      if (students.error) {
        toast('Gagal memuat ringkasan pelajar: ' + students.error.message, 'err');
        setFailed(true);
      } else {
        setData(students.data);
      }
      if (roster.error) {
        toast('Gagal memuat pengajar dan karyawan: ' + roster.error.message, 'err');
        setPeopleFailed(true);
      } else {
        setPeople(roster.data);
      }
      if (dailyAttendance.error) {
        toast('Gagal memuat absensi hari ini: ' + dailyAttendance.error.message, 'err');
        setAttendanceFailed(true);
      } else {
        setAttendance(dailyAttendance.data);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const d = useMemo(() => {
    if (!data) return null;
    const now = ym(new Date());
    const month = s => (s.tanggal_pendaftaran ? ym(new Date(s.tanggal_pendaftaran)) : null);
    const thisM = data.filter(s => month(s) === now).length;
    const lastM = data.filter(s => month(s) === now - 1).length;
    const diff = thisM - lastM;
    const registrations = data
      .filter(s => s.tanggal_pendaftaran && !isNaN(new Date(s.tanggal_pendaftaran)))
      .map(s => ({ date: new Date(s.tanggal_pendaftaran), amount: Number(s.rincian_biaya?.total) || 0 }));
    const dates = registrations.map(row => row.date);
    const kelas = countBy(data, kelasOf);
    const byDate = (a, b) => new Date(b.tanggal_pendaftaran || 0) - new Date(a.tanggal_pendaftaran || 0) || b.id - a.id; // tanggal daftar terbaru dulu
    return {
      stats: [
        ['Pelajar aktif', data.length, 'belum diarsipkan'],
        ['Pendaftar bulan ini', thisM, `${diff >= 0 ? '+' : ''}${diff} dari bulan lalu`],
        ['Total biaya', rupiah(data.reduce((a, s) => a + (s.rincian_biaya?.total || 0), 0)), 'dari semua rincian biaya'],
        ['Tanpa kontak', data.filter(s => !s.nomor_ponsel && !s.nomor_ponsel_ayah && !s.nomor_ponsel_ibu).length, 'belum ada nomor ponsel'],
      ],
      dates,
      registrations,
      kelasRows: [...KELAS, ...Object.keys(kelas).filter(k => !KELAS.includes(k))].filter(k => kelas[k]).map(k => [k, kelas[k]]),
      progRows: Object.entries(countBy(data, s => s.pilihan_program_bimbel)).sort((a, b) => b[1] - a[1]).slice(0, 6),
      recent: [...data].sort(byDate).slice(0, 6),
    };
  }, [data]);

  const chart = useMemo(() => {
    if (!d) return null;
    const b = makeBuckets(mode, d.dates);
    const by = new Map(b.items.map(x => [x.key, { ...x, n: 0, income: 0 }]));
    d.registrations.forEach(row => {
      const e = by.get(b.keyOf(row.date));
      if (e) {
        e.n++;
        e.income += row.amount;
      }
    });
    const bars = [...by.values()];
    return {
      bars,
      max: Math.max(...bars.map(x => x.n), 1),
      total: bars.reduce((a, x) => a + x.n, 0),
      income: bars.reduce((a, x) => a + x.income, 0),
      range: b.range,
    };
  }, [d, mode]);

  const activePeople = people?.filter(person => person.active) || [];
  const teachingStaff = activePeople.filter(person => person.role === 'pengajar');
  const employees = activePeople.filter(person => person.role === 'karyawan');
  const activeIds = new Set(activePeople.map(person => person.id));
  const presentIds = new Set((attendance || []).filter(record => activeIds.has(record.user_id)).map(record => record.user_id));
  const presentCount = presentIds.size;
  const lateCount = attendance?.filter(record => record.checkin_status === 'late').length;
  const absentCount = people ? Math.max(activePeople.length - presentCount, 0) : null;

  return (
    <>
      <div className="head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{today}</p>
        </div>
      </div>

      <section className="mods" aria-label="Modul">
        {NAV.filter(n => n.id !== 'dashboard').map(n => {
          const inner = (
            <>
              <span className="ic"><Icon name={n.icon} size={20} /></span>
              <b>{n.label}</b>
              <p>{n.desc || ''}</p>
              <span>{n.href ? (n.id === 'data' && data ? `${data.length} pelajar` : '') : 'Segera hadir'}</span>
            </>
          );
          return n.href ? (
            <Link key={n.id} href={n.href} className="card mod">{inner}</Link>
          ) : (
            <div key={n.id} className="card mod soon">{inner}</div>
          );
        })}
      </section>

      <section className="stats" aria-label="Ringkasan">
        {d
          ? d.stats.map(([l, v, n]) => (
              <div className="card stat" key={l}>
                <span>{l}</span>
                <b>{v}</b>
                <small>{n}</small>
              </div>
            ))
          : !failed && [0, 1, 2, 3].map(i => <div className="card skel" key={i} />)}
        {people
          ? [
              ['Pengajar aktif', teachingStaff.length, `${people.filter(person => person.role === 'pengajar' && !person.active).length} nonaktif`],
              ['Karyawan aktif', employees.length, `${people.filter(person => person.role === 'karyawan' && !person.active).length} nonaktif`],
            ].map(([label, value, note]) => (
              <div className="card stat" key={label}>
                <span>{label}</span><b>{value}</b><small>{note}</small>
              </div>
            ))
          : !peopleFailed && [0, 1].map(i => <div className="card skel" key={`people-${i}`} />)}
        {attendance
          ? [
              ['Hadir hari ini', presentCount, `${attendance.length} catatan absensi`],
              ['Belum hadir', absentCount, 'pengguna aktif'],
              ['Terlambat', lateCount, 'check-in hari ini'],
            ].map(([label, value, note]) => (
              <div className="card stat" key={label}>
                <span>{label}</span><b>{value}</b><small>{note}</small>
              </div>
            ))
          : !attendanceFailed && [0, 1, 2].map(i => <div className="card skel" key={`attendance-${i}`} />)}
      </section>

      <section className="panels">
        <div className="card chart">
          <div className="ch">
            <div>
              <h2>Pendaftaran &amp; Pendapatan</h2>
              <small>{chart ? `${chart.range} · ${chart.total} pendaftar · ${rupiah(chart.income)}` : ''}</small>
              <small>Pendapatan dihitung dari rincian biaya pada tanggal pendaftaran.</small>
            </div>
            <div className="seg" role="group" aria-label="Rentang waktu grafik">
              {[['day', 'Hari'], ['month', 'Bulan'], ['year', 'Tahun']].map(([m, l]) => (
                <button key={m} type="button" className={mode === m ? 'on' : undefined} aria-pressed={mode === m} onClick={() => setMode(m)}>{l}</button>
              ))}
            </div>
          </div>
          <div className={'vb' + (mode === 'day' ? ' dense' : '')}>
            {chart?.bars.map(x => (
              <div key={x.key} title={`${x.full}: ${x.n} pendaftar · Pendapatan ${rupiah(x.income)}`}>
                <i>
                  {x.n || mode !== 'day' ? <b>{x.n}</b> : null}
                  <u style={{ height: `${(x.n / chart.max) * 82}%` }} />
                </i>
                <span>{x.label || '\u00a0'}</span>
              </div>
            ))}
          </div>
          <div className="registration-details" aria-label="Rincian pendaftaran dan pendapatan">
            <div className="registration-detail heading">
              <b>{mode === 'day' ? 'Tanggal' : mode === 'month' ? 'Bulan' : 'Tahun'}</b>
              <b>Pendaftar</b>
              <b>Pendapatan</b>
            </div>
            {chart?.bars.map(row => (
              <div className="registration-detail" key={row.key}>
                <span>{row.full}</span>
                <span>{row.n}</span>
                <span>{rupiah(row.income)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Pendaftar terbaru</h2>
          <div>
            {d?.recent.length ? (
              d.recent.map(s => (
                <Link className="li" key={s.id} href={`/siswa?id=${s.id}`}>
                  <span className="av">{(s.nama_lengkap || '?').trim().slice(0, 1).toUpperCase()}</span>
                  <div>
                    <b>{s.nama_lengkap || '-'}</b>
                    <small>{[kelasOf(s), s.pilihan_program_bimbel].filter(Boolean).join(', ') || 'Belum ada program'}</small>
                  </div>
                  <small>{fmtDate(s.tanggal_pendaftaran)}</small>
                </Link>
              ))
            ) : d ? (
              <p className="muted">Belum ada pendaftar.</p>
            ) : null}
          </div>
        </div>

        <div className="card">
          <div className="ch">
            <div>
              <h2>Pengajar aktif</h2>
              <small>{people ? `${teachingStaff.length} orang` : peopleFailed ? 'Data tidak tersedia' : 'Memuat data…'}</small>
            </div>
            <Link className="btn ghost" href="/pengajar">Kelola</Link>
          </div>
          {teachingStaff.slice(0, 5).map(person => (
            <div className="li" key={person.id}>
              <span className="av">{(person.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
              <div><b>{person.nama || '-'}</b><small>{[person.kode_pengajar, ...(person.mata_pelajaran || [])].filter(Boolean).join(' · ') || 'Belum ada detail pengajar'}</small></div>
            </div>
          ))}
          {people && !teachingStaff.length && <p className="muted">Belum ada pengajar aktif.</p>}
          {people && teachingStaff.length > 5 && <Link className="more" href="/pengajar">Lihat semua pengajar</Link>}
        </div>

        <div className="card">
          <div className="ch">
            <div>
              <h2>Karyawan aktif</h2>
              <small>{people ? `${employees.length} orang` : peopleFailed ? 'Data tidak tersedia' : 'Memuat data…'}</small>
            </div>
            <Link className="btn ghost" href="/karyawan">Kelola</Link>
          </div>
          {employees.slice(0, 5).map(person => (
            <div className="li" key={person.id}>
              <span className="av">{(person.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
              <div><b>{person.nama || '-'}</b><small>{[person.posisi, person.unit_kerja].filter(Boolean).join(' · ') || 'Belum ada posisi atau unit kerja'}</small></div>
            </div>
          ))}
          {people && !employees.length && <p className="muted">Belum ada karyawan aktif.</p>}
          {people && employees.length > 5 && <Link className="more" href="/karyawan">Lihat semua karyawan</Link>}
        </div>

        <div className="card">
          <div className="ch">
            <div>
              <h2>Absensi hari ini</h2>
              <small>{attendance ? `${attendance.length} catatan` : attendanceFailed ? 'Data tidak tersedia' : 'Memuat data…'}</small>
            </div>
            <Link className="btn ghost" href="/absensi/laporan">Laporan</Link>
          </div>
          {attendance?.slice(0, 6).map(record => (
            <div className="li dash-attendance" key={record.id}>
              <span className="av">{(record.users?.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
              <div>
                <b>{record.users?.nama || '-'}</b>
                <small>{[ROLE_LABEL[record.users?.role] || record.users?.role, record.shifts?.nama_shift].filter(Boolean).join(' · ')}</small>
              </div>
              <div className="dash-attendance-times">
                <span>{hhmm(record.checkin_at) || '-'}{record.checkin_status ? ` · ${IN_LABEL[record.checkin_status] || record.checkin_status}` : ''}</span>
                <small>{record.checkout_at ? `Pulang ${hhmm(record.checkout_at)}` : 'Belum pulang'}</small>
              </div>
            </div>
          ))}
          {attendance && !attendance.length && <p className="muted">Belum ada absensi hari ini.</p>}
        </div>

        <div className="card">
          <h2>Pelajar per tingkat kelas</h2>
          <div>{d && <HBars rows={d.kelasRows} />}</div>
        </div>
        <div className="card">
          <h2>Pelajar per program</h2>
          <div>{d && <HBars rows={d.progRows} />}</div>
        </div>
      </section>
    </>
  );
}
