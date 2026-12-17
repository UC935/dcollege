'use client';

import CrudPage from '@/components/crud/CrudPage';
import { guruConfig } from '@/config/guru.config';

export default function Page() {
  return <CrudPage config={guruConfig} />;
}
