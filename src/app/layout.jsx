import { Geist } from 'next/font/google';
import './globals.css';
import UiHost from '@/components/common/UiHost';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });

export const metadata = {
  title: { default: 'Deni’s College', template: '%s | Deni’s College' },
  description: 'Aplikasi admin Deni’s College',
  robots: { index: false, follow: false }, // aplikasi admin internal
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#000000',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={geist.variable}>
        {children}
        <UiHost />
      </body>
    </html>
  );
}
