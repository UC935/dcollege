import AbsensiPage from '@/components/features/attendance/AbsensiPage';
import { Suspense } from 'react';

export const metadata = { title: 'Laporan Absensi' };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AbsensiPage />
    </Suspense>
  );
}
