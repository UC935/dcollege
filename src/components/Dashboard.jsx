'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import { db, fetchAll } from '@/lib/supabase';
import { KELAS, NAV, TABLE, hasDraft } from '@/lib/constants';
import { fmtDate, kelasOf, rupiah } from '@/lib/format';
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

/* Rentang grafik pendaftaran: hari (30 hari), bulan (12 bulan), tahun (maks. 5) */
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
  const from = Math.max(Math.min(y, ...dates.map(d => d.getFullYear())), y - 4);
  return {
    keyOf: d => d.getFullYear(),
    range: from === y ? String(y) : `${from} – ${y}`,
    items: Array.from({ length: y - from + 1 }, (_, i) => ({ key: from + i, label: String(from + i), full: String(from + i) })),
  };
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState('month');
  const [today, setToday] = useState('');
  const [draft, setDraft] = useState(false);

  useEffect(() => {
    setDraft(hasDraft());
    setToday(new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    let alive = true;
    (async () => {
      const { data, error } = await fetchAll(() =>
        db
          .from(TABLE)
          .select('id,nama_lengkap,tingkat_kelas,tingkat_kelas_label,pilihan_program_bimbel,tanggal_pendaftaran,rincian_biaya,nomor_ponsel,nomor_ponsel_ayah,nomor_ponsel_ibu')
          .is('deleted_at', null)
          .order('id', { ascending: false }),
      );
      if (!alive) return;
      if (error) {
        toast('Gagal memuat data: ' + error.message, 'err');
        setFailed(true);
        return;
      }
      setData(data);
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
    const dates = data.map(s => s.tanggal_pendaftaran && new Date(s.tanggal_pendaftaran)).filter(x => x && !isNaN(x));
    const kelas = countBy(data, kelasOf);
    const byDate = (a, b) => new Date(b.tanggal_pendaftaran || 0) - new Date(a.tanggal_pendaftaran || 0) || b.id - a.id; // tanggal daftar terbaru dulu
    return {
      stats: [
        ['Total pelajar', data.length, 'terdaftar'],
        ['Pendaftar bulan ini', thisM, `${diff >= 0 ? '+' : ''}${diff} dari bulan lalu`],
        ['Total biaya', rupiah(data.reduce((a, s) => a + (s.rincian_biaya?.total || 0), 0)), 'dari semua rincian biaya'],
        ['Tanpa kontak', data.filter(s => !s.nomor_ponsel && !s.nomor_ponsel_ayah && !s.nomor_ponsel_ibu).length, 'belum ada nomor ponsel'],
      ],
      dates,
      kelasRows: [...KELAS, ...Object.keys(kelas).filter(k => !KELAS.includes(k))].filter(k => kelas[k]).map(k => [k, kelas[k]]),
      progRows: Object.entries(countBy(data, s => s.pilihan_program_bimbel)).sort((a, b) => b[1] - a[1]).slice(0, 6),
      recent: [...data].sort(byDate).slice(0, 6),
    };
  }, [data]);

  const chart = useMemo(() => {
    if (!d) return null;
    const b = makeBuckets(mode, d.dates);
    const by = new Map(b.items.map(x => [x.key, { ...x, n: 0 }]));
    d.dates.forEach(x => {
      const e = by.get(b.keyOf(x));
      if (e) e.n++;
    });
    const bars = [...by.values()];
    return { bars, max: Math.max(...bars.map(x => x.n), 1), total: bars.reduce((a, x) => a + x.n, 0), range: b.range };
  }, [d, mode]);

  return (
    <>
      <div className="head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{today}</p>
        </div>
        <Link className="btn" href="/siswa?new=1" data-draft={draft ? '' : undefined}>
          <Icon name="plus" />Tambah pelajar
        </Link>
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
      </section>

      <section className="panels">
        <div className="card chart">
          <div className="ch">
            <div>
              <h2>Pendaftaran 1 tahun terakhir</h2>
              <small>{chart ? `${chart.range} · ${chart.total} pendaftar` : ''}</small>
            </div>
            <div className="seg" role="group" aria-label="Rentang waktu grafik">
              {[['day', 'Hari'], ['month', 'Bulan'], ['year', 'Tahun']].map(([m, l]) => (
                <button key={m} type="button" className={mode === m ? 'on' : undefined} aria-pressed={mode === m} onClick={() => setMode(m)}>{l}</button>
              ))}
            </div>
          </div>
          <div className={'vb' + (mode === 'day' ? ' dense' : '')}>
            {chart?.bars.map(x => (
              <div key={x.key} title={`${x.full}: ${x.n} pendaftar`}>
                <i>
                  {x.n || mode !== 'day' ? <b>{x.n}</b> : null}
                  <u style={{ height: `${(x.n / chart.max) * 82}%` }} />
                </i>
                <span>{x.label || '\u00a0'}</span>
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
