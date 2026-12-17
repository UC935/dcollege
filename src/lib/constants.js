/* Konstanta bersama. Menambah halaman baru: buat folder di src/app/(app)/<nama>/page.jsx,
   lalu beri entri NAV-nya `href`. Sidebar dan kartu modul di dashboard muncul otomatis. */

export const TABLE = 'FORMULIR PENDAFTARAN SISWA';
export const KELAS = ['5 SD', '6 SD', '7 SMP', '8 SMP', '9 SMP', '10 SMA', '11 SMA', '12 SMA', 'ALUMNI'];
export const DRAFT_KEY = 'dcollege:draft:siswa'; // draf form "Tambah pelajar" (localStorage)

export const hasDraft = () => {
  try {
    return !!localStorage.getItem(DRAFT_KEY);
  } catch {
    return false;
  }
};

/* icon = nama ikon di components/ui/Icon.jsx. Tanpa href = tampil sebagai "Segera". */
export const NAV = [
  { id: 'dashboard', label: 'Dashboard', href: '/', icon: 'grid' },
  {
    id: 'data',
    label: 'Data Anggota',
    href: '/siswa',
    icon: 'users',
    desc: 'Kelola data pelajar, pengajar, dan karyawan.',
    children: [
      { id: 'pelajar', label: 'Pelajar', href: '/siswa' },
      { id: 'pengajar', label: 'Pengajar', href: '/pengajar' },
      { id: 'karyawan', label: 'Karyawan', href: '/karyawan' },
    ],
  },
  { id: 'jadwal', label: 'Jadwal', icon: 'cal', desc: 'Jadwal kelas dan pengajar.' },
  {
    id: 'absensi',
    label: 'Absensi',
    href: '/absensi/laporan',
    icon: 'check',
    desc: 'Kelola shift, kartu RFID, dan laporan kehadiran.',
    children: [
      { id: 'shift', label: 'Shift', href: '/absensi/shift' },
      { id: 'kartu', label: 'Data Kartu', href: '/absensi/kartu' },
      { id: 'laporan', label: 'Laporan', href: '/absensi/laporan' },
    ],
  },
];

export const isActive = (n, pathname) =>
  !!n.href && (
    n.href === '/'
      ? pathname === '/'
      : pathname === n.href.split('?')[0] ||
        pathname.startsWith(n.href.split('?')[0] + '/') ||
        !!n.children?.some(child => pathname === child.href)
  );
