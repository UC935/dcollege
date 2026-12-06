'use client';
import { useEffect, useRef } from 'react';

/* Pembungkus <dialog> native. Dipasang = terbuka (showModal); lepas dari pohon React = tertutup.
   - onClose  : dipanggil saat pengguna menutup (Esc). Induk yang memutuskan (biasanya melepas komponen).
   - backdrop : klik di luar kotak dialog ikut menutup.
   - locked   : Esc/klik luar diabaikan (mis. saat impor sedang berjalan). */
export default function Modal({ onClose, className, label, backdrop = false, locked = false, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      onCancel={e => {
        e.preventDefault(); // kita yang menutup, lewat induk
        if (!locked) onClose?.();
      }}
      onClose={() => {
        // jalur cadangan: browser menutup dialog tanpa event cancel (mis. Esc dua kali di Chrome)
        if (locked) ref.current?.showModal();
        else onClose?.();
      }}
      onClick={e => {
        if (backdrop && !locked && e.target === ref.current) onClose?.();
      }}
    >
      {children}
    </dialog>
  );
}
