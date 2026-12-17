'use client';
import { useState } from 'react';
import Icon from '@/components/ui/Icon';
import RfidCards from './RfidCards';
import RfidEnrollment from './RfidEnrollment';

export default function KartuPage() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  const refresh = () => setRefreshToken(value => value + 1);

  return (
    <>
      <div className="head">
        <div>
          <h1>Data Kartu</h1>
          <p className="muted">Kelola kartu RFID dan penghubungannya dengan pengguna.</p>
        </div>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          <Icon name="plus" />Tambah kartu RFID
        </button>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Cari nama atau UID kartu…"
            aria-label="Cari kartu"
            value={q}
            onChange={event => setQ(event.target.value)}
          />
        </div>
      </div>

      <RfidCards query={q} refreshToken={refreshToken} onChanged={refresh} />

      {open && (
        <RfidEnrollment
          onClose={() => setOpen(false)}
          onDone={() => {
            refresh();
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
