'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from '@/components/ui/Icon';
import { db } from '@/services/supabase';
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
  const [dataOpen, setDataOpen] = useState(true);
  const [absensiOpen, setAbsensiOpen] = useState(true);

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
  useEffect(() => {
    try {
      setDataOpen(localStorage.getItem('dcollege:data-nav') !== 'closed');
    } catch {}
    try {
      setAbsensiOpen(localStorage.getItem('dcollege:absensi-nav') !== 'closed');
    } catch {}
  }, []);
  useEffect(() => {
    const dataNav = NAV.find(item => item.id === 'data');
    const inDataSection = dataNav?.children.some(child => pathname === child.href || pathname.startsWith(child.href + '/'));
    const next = !!inDataSection;
    setDataOpen(next);
    try {
      localStorage.setItem('dcollege:data-nav', next ? 'open' : 'closed');
    } catch {}
    const absensiNav = NAV.find(item => item.id === 'absensi');
    const inAbsensiSection = absensiNav?.children.some(child => pathname === child.href || pathname.startsWith(child.href + '/'));
    const nextAbsensi = !!inAbsensiSection;
    setAbsensiOpen(nextAbsensi);
    try {
      localStorage.setItem('dcollege:absensi-nav', nextAbsensi ? 'open' : 'closed');
    } catch {}
  }, [pathname]);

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
                {n.children ? (
                  <button
                    type="button"
                    className={'nav data-toggle' + (on ? ' on' : '')}
                    aria-expanded={n.id === 'absensi' ? absensiOpen : dataOpen}
                    onClick={() => {
                      if (n.id === 'absensi') {
                        const next = !absensiOpen;
                        setAbsensiOpen(next);
                        try {
                          localStorage.setItem('dcollege:absensi-nav', next ? 'open' : 'closed');
                        } catch {}
                      } else {
                        const next = !dataOpen;
                        setDataOpen(next);
                        try {
                          localStorage.setItem('dcollege:data-nav', next ? 'open' : 'closed');
                        } catch {}
                      }
                    }}
                  >
                    <Icon name={n.icon} />
                    {n.label}
                    <Icon name="chev" size={16} />
                  </button>
                ) : (
                  <Link className={'nav' + (on ? ' on' : '')} href={n.href} aria-current={on ? 'page' : undefined} onClick={() => setNavOpen(false)}>
                    <Icon name={n.icon} />
                    {n.label}
                  </Link>
                )}
                {n.children && (
                  <div className={'nav-sub' + ((n.id === 'absensi' ? absensiOpen : dataOpen) ? '' : ' collapsed')}>
                    {n.children.map(child => (
                      <Link
                        key={child.id}
                        className={'nav sub' + (pathname === child.href ? ' on' : '')}
                        href={child.href}
                        onClick={() => setNavOpen(false)}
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
