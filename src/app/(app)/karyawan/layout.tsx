import type { ReactNode } from 'react';

export const metadata = { title: 'Karyawan' };

export default function Layout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
