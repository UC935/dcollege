'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { db } from '@/services/supabase';

// hanya izinkan tujuan berupa halaman lokal (cegah open redirect)
const nextUrl = () => {
  const n = new URLSearchParams(window.location.search).get('next') || '';
  return /^\/(?!\/)[\w\-\/]*(\?[\w=&%-]*)?$/.test(n) ? n : '/';
};

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => {
      if (data.session) router.replace(nextUrl());
    });
  }, [router]);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const { error } = await db.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) {
      setErr('Email atau kata sandi salah.');
      setBusy(false);
      return;
    }
    router.replace(nextUrl());
  }

  return (
    <div className="login">
      <form className="card lg-card" onSubmit={submit} noValidate>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Masuk</h1>
          <p className="muted">Deni’s College · Admin</p>
        </div>
        <label>
          Email
          <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>
          Kata sandi
          <input type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} />
        </label>
        <p className="lg-err" role="alert">{err}</p>
        <button className="btn" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</button>
      </form>
    </div>
  );
}
