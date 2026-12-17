import type { ReactNode } from 'react';

export const metadata = { title: 'Shift' };

export default function Layout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
