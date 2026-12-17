'use client';

import CrudPage from '@/components/crud/CrudPage';
import { shiftConfig } from '@/config/shift.config';

export default function Page() {
  return <CrudPage config={shiftConfig} />;
}
