'use client';

import CrudPage from '@/components/crud/CrudPage';
import { karyawanConfig } from '@/config/karyawan.config';

export default function Page() {
  return <CrudPage config={karyawanConfig} />;
}
