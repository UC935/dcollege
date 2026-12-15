'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { db } from '@/lib/supabase';
import { NAV, isActive } from '@/lib/constants';
import { getTheme, setTheme } from '@/lib/theme';

/* Sidebar + top bar mobile + auth guard. Tanpa sesi login, isi halaman tidak ditampilkan.
   Keamanan data tetap bertumpu pada RLS di Supabase (supabase/security.sql). */
export default function AppShell({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [theme, setThemeState] = useState('dark');
  const [navSearch, setNavSearch] = useState('');

  useEffect(() => {
    let alive = true;
    db.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (!data.session) router.replace('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
      else setReady(true);
    });
    const { data: sub } = db.auth.onAuthStateChange(ev => {
      if (ev === 'SIGNED_OUT') router.replace('/login');
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => setThemeState(getTheme()), []);
  useEffect(() => setNavSearch(window.location.search), [pathname]);

  // menu mobile: tutup saat pindah halaman; kelas nav-open dipakai CSS pada <body>
  useEffect(() => setNavOpen(false), [pathname]);
  useEffect(() => {
    document.body.classList.toggle('nav-open', navOpen);
    return () => document.body.classList.remove('nav-open');
  }, [navOpen]);

  if (!ready) return null;

  const light = theme === 'light';
  const themeLabel = light ? 'Beralih ke mode gelap' : 'Beralih ke mode terang';
  const flip = () => setThemeState(setTheme(light ? 'dark' : 'light'));
  const logout = async () => {
    await db.auth.signOut();
    router.replace('/login');
  };

  return (
    <>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Buka menu" onClick={() => setNavOpen(true)}>
          <Icon name="menu" size={20} />
        </button>
        Deni’s College
        <button type="button" className="icon-btn" title={themeLabel} aria-label={themeLabel} onClick={flip}>
          <Icon name={light ? 'moon' : 'sun'} size={20} />
        </button>
      </header>

      <aside className="side">
        <Link className="brand" href="/">
          <span className="logo">D</span>
          <span>
            Deni’s College<small>Admin</small>
          </span>
        </Link>
        <nav>
          {NAV.map(n => {
            if (!n.href)
              return (
                <a key={n.id} className="nav soon" aria-disabled="true">
                  <Icon name={n.icon} />
                  {n.label}
                  <em>Segera</em>
                </a>
              );
            const on = isActive(n, pathname);
            return (
              <div key={n.id} className="nav-group">
                <Link className={'nav' + (on ? ' on' : '')} href={n.href} aria-current={on ? 'page' : undefined} onClick={() => setNavOpen(false)}>
                  <Icon name={n.icon} />
                  {n.label}
                </Link>
                {n.children && (
                  <div className="nav-sub">
                    {n.children.map(child => (
                      <Link
                        key={child.id}
                        className={'nav sub' + (
                          child.href === '/siswa'
                            ? pathname === '/siswa' ? ' on' : ''
                            : pathname === '/absensi' && new URLSearchParams(navSearch).get('role') === child.id ? ' on' : ''
                        )}
                        href={child.href}
                        onClick={() => {
                          setNavSearch(child.href.includes('?') ? child.href.slice(child.href.indexOf('?')) : '');
                          setNavOpen(false);
                        }}
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <button type="button" className="nav theme" title={themeLabel} aria-label={themeLabel} onClick={flip}>
          <Icon name={light ? 'moon' : 'sun'} />
          {light ? 'Mode gelap' : 'Mode terang'}
        </button>
        <button type="button" className="nav" onClick={logout}>
          <Icon name="out" />
          Keluar
        </button>
      </aside>
      <div className="scrim" onClick={() => setNavOpen(false)} />

      <main>{children}</main>
    </>
  );
}
