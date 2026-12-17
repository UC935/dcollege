/* Helper halaman Absensi. Zona waktu mengikuti server (TZ_OFFSET_MINUTES di API tap):
   WIB = 420, WITA = 480, WIT = 540. Ubah lewat NEXT_PUBLIC_TZ_OFFSET_MINUTES bila perlu. */
import { loadXLSX } from '@/services/student-excel';
import { toast } from '@/services/ui-events';

export const TZ_OFFSET = Number(process.env.NEXT_PUBLIC_TZ_OFFSET_MINUTES ?? 420);

export const ROLE_LABEL = { siswa: 'Pelajar', pengajar: 'Pengajar', karyawan: 'Karyawan' };
export const IN_LABEL = { ontime: 'Tepat waktu', late: 'Terlambat' };
export const OUT_LABEL = { ontime: 'Tepat waktu', late: 'Lewat batas' };

const p2 = n => String(n).padStart(2, '0');
const shifted = v => new Date(new Date(v).getTime() + TZ_OFFSET * 60_000);

/* YYYY-MM-DD menurut waktu lokal (bukan UTC) */
export const todayStr = () => shifted(Date.now()).toISOString().slice(0, 10);

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const fmtDay = dateStr =>
  new Date(dateStr + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ISO → "07:05" (waktu lokal); kosong bila tidak ada */
export function hhmm(iso) {
  if (!iso) return '';
  const d = shifted(iso);
  return isNaN(d) ? '' : `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

export function durasi(a, b) {
  if (!a || !b) return '';
  const m = Math.round((new Date(b) - new Date(a)) / 60_000);
  if (!(m >= 0)) return '';
  return m >= 60 ? `${Math.floor(m / 60)}j ${m % 60}m` : `${m}m`;
}

export const shiftRange = s => (s ? `${String(s.start_time).slice(0, 5)}–${String(s.end_time).slice(0, 5)}` : '');

export async function exportAbsensi(rows, date) {
  if (!rows.length) return toast('Tidak ada data untuk diunduh', 'err');
  const XLSX = await loadXLSX();
  if (!XLSX) return;
  const data = rows.map(r => ({
    Tanggal: date,
    Nama: r.users?.nama ?? '',
    Peran: ROLE_LABEL[r.users?.role] ?? r.users?.role ?? '',
    Shift: r.shifts?.nama_shift ?? '',
    'Jam masuk': hhmm(r.checkin_at),
    'Status masuk': IN_LABEL[r.checkin_status] ?? '',
    'Jam pulang': hhmm(r.checkout_at),
    'Status pulang': OUT_LABEL[r.checkout_status] ?? '',
    Durasi: durasi(r.checkin_at, r.checkout_at),
  }));
  const sheet = XLSX.utils.json_to_sheet(data);
  sheet['!cols'] = Object.keys(data[0]).map(() => ({ wch: 16 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Absensi');
  XLSX.writeFile(book, `absensi-${date}.xlsx`);
  toast(`${data.length} data diunduh`);
}
