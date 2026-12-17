export const rupiah = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

export const fmtDate = (raw, time) => {
  const d = new Date(raw);
  return raw && !isNaN(d)
    ? d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', ...(time && { hour: '2-digit', minute: '2-digit' }) })
    : '-';
};

/* nomor ponsel tersimpan sebagai angka kehilangan 0 di depan → tambahkan lagi */
export const tel = v => {
  const s = String(v ?? '').replace(/\D/g, '');
  return s && (s.startsWith('0') ? s : '0' + s);
};

export const kelasOf = s =>
  s.tingkat_kelas_label || (s.tingkat_kelas ? `${s.tingkat_kelas} ${s.tingkat_kelas <= 6 ? 'SD' : s.tingkat_kelas <= 9 ? 'SMP' : 'SMA'}` : '');

export const digits = v => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.startsWith('62') ? '0' + d.slice(2) : d;
};
export const fmtPhone = v => digits(v).slice(0, 13).replace(/(\d{4})(?=\d)/g, '$1-');

export const num = v => +String(v ?? '').replace(/\D/g, '') || 0;
export const fmtNum = n => (n ? Number(n).toLocaleString('id-ID') : '');

/* "sman 1  jambi" dan "SMAN 1 JAMBI" dianggap nilai yang sama */
export const norm = v => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

export const collator = new Intl.Collator('id', { numeric: true });
