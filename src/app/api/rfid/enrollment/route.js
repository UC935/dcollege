import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { TABLE } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const respond = (body, status = 200) => NextResponse.json(body, { status });
const ALLOWED_ROLES = new Set(['siswa', 'pengajar', 'karyawan']);

function adminClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase server credentials are not configured');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function normalizeUid(value) {
  const uid = String(value || '').trim().replace(/[\s:-]/g, '').toUpperCase();
  return /^(?:[0-9A-F]{2}){2,16}$/.test(uid) ? uid : null;
}

async function authenticatedUser(supabase, req) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error) return null;
  return data.user || null;
}

async function ensurePerson(supabase, role, personId) {
  if (!ALLOWED_ROLES.has(role) || !personId) return { error: 'Pilih orang yang valid.', status: 400 };

  if (role === 'siswa') {
    const { data: student, error: studentError } = await supabase
      .from(TABLE)
      .select('id,nama_lengkap')
      .is('deleted_at', null)
      .eq('id', String(personId))
      .maybeSingle();
    if (studentError) return { error: studentError.message, status: 500 };
    if (!student) return { error: 'Data pelajar tidak ditemukan.', status: 404 };

    const studentId = String(student.id);
    const { data: linked, error: linkedError } = await supabase
      .from('users')
      .select('id, nama, role, active')
      .eq('student_id', studentId)
      .maybeSingle();
    if (linkedError) return { error: linkedError.message, status: 500 };
    if (linked) {
      if (linked.role !== 'siswa') return { error: 'Data pelajar terhubung ke peran yang tidak sesuai.', status: 409 };
      const { data, error } = await supabase
        .from('users')
        .update({ nama: student.nama_lengkap })
        .eq('id', linked.id)
        .select('id,nama,role')
        .single();
      return error ? { error: error.message, status: 500 } : { user: data };
    }

    const { data: sameName, error: nameError } = await supabase
      .from('users')
      .select('id')
      .eq('role', 'siswa')
      .eq('nama', student.nama_lengkap)
      .is('student_id', null)
      .limit(2);
    if (nameError) return { error: nameError.message, status: 500 };
    if (sameName?.length > 1) {
      return { error: 'Ada beberapa data absensi pelajar dengan nama yang sama. Tautkan data tersebut terlebih dahulu.', status: 409 };
    }
    if (sameName?.length === 1) {
      const { data, error } = await supabase
        .from('users')
        .update({ student_id: studentId })
        .eq('id', sameName[0].id)
        .select('id,nama,role')
        .single();
      return error ? { error: error.message, status: 500 } : { user: data };
    }

    const { data, error } = await supabase
      .from('users')
      .insert({ nama: student.nama_lengkap, role: 'siswa', active: false, student_id: studentId })
      .select('id,nama,role')
      .single();
    return error ? { error: error.message, status: 500 } : { user: data };
  }

  const { data, error } = await supabase
    .from('users')
    .select('id,nama,role,active')
    .eq('id', String(personId))
    .eq('role', role)
    .maybeSingle();
  if (error) return { error: error.message, status: 500 };
  if (!data) return { error: `${role === 'pengajar' ? 'Pengajar' : 'Karyawan'} tidak ditemukan.`, status: 404 };
  if (!data.active) return { error: 'Aktifkan data terlebih dahulu sebelum mendaftarkan kartu.', status: 409 };
  return { user: data };
}

async function assignUid(supabase, userId, value) {
  const uid = normalizeUid(value);
  if (!uid) return { error: 'UID tidak valid. UID harus berupa 4–32 digit heksadesimal.', status: 400 };
  const { data: existing, error: lookupError } = await supabase
    .from('users')
    .select('id,nama')
    .ilike('rfid_uid', uid)
    .maybeSingle();
  if (lookupError) return { error: lookupError.message, status: 500 };
  if (existing && String(existing.id) !== String(userId)) {
    return { error: `Kartu sudah terhubung dengan ${existing.nama}.`, status: 409 };
  }
  const { data, error } = await supabase
    .from('users')
    .update({ rfid_uid: uid, active: true })
    .eq('id', userId)
    .select('id,nama,rfid_uid')
    .single();
  if (error) {
    const conflict = error.code === '23505';
    return { error: conflict ? 'UID kartu sudah dipakai orang lain.' : error.message, status: conflict ? 409 : 500 };
  }
  return { user: data };
}

async function appAction(supabase, user, body) {
  if (body.action === 'assign' || body.action === 'start') {
    const target = await ensurePerson(supabase, body.role, body.person_id);
    if (target.error) return respond({ error: target.error }, target.status);

    if (body.action === 'assign') {
      const result = await assignUid(supabase, target.user.id, body.rfid_uid);
      if (result.error) return respond({ error: result.error }, result.status);
      return respond({ ok: true, user: result.user });
    }

    const { error: expireError } = await supabase
      .from('rfid_enrollment_sessions')
      .update({ status: 'expired' })
      .in('status', ['pending', 'scanned'])
      .lte('expires_at', new Date().toISOString());
    if (expireError) return respond({ error: expireError.message }, 500);
    const { data: pending, error: pendingError } = await supabase
      .from('rfid_enrollment_sessions')
      .select('id')
      .in('status', ['pending', 'scanned'])
      .maybeSingle();
    if (pendingError) return respond({ error: pendingError.message }, 500);
    if (pending) return respond({ error: 'Sesi scan kartu lain masih aktif.' }, 409);

    const expiresAt = new Date(Date.now() + 2 * 60_000).toISOString();
    const { data: session, error } = await supabase
      .from('rfid_enrollment_sessions')
      .insert({
        user_id: String(target.user.id),
        person_name: target.user.nama,
        created_by: String(user.id),
        expires_at: expiresAt,
      })
      .select('id,expires_at')
      .single();
    if (error) {
      if (error.code === '23505') return respond({ error: 'Sesi scan kartu lain masih aktif.' }, 409);
      return respond({ error: error.message }, 500);
    }
    return respond({ ok: true, session_id: session.id, expires_at: session.expires_at });
  }

  if (body.action === 'status' || body.action === 'cancel') {
    if (!body.session_id) return respond({ error: 'Sesi pendaftaran tidak valid.' }, 400);
    const { data: session, error } = await supabase
      .from('rfid_enrollment_sessions')
      .select('id,status,expires_at,created_by,scanned_uid')
      .eq('id', body.session_id)
      .maybeSingle();
    if (error) return respond({ error: error.message }, 500);
    if (!session || session.created_by !== String(user.id)) return respond({ error: 'Sesi pendaftaran tidak ditemukan.' }, 404);
    if (['pending', 'scanned'].includes(session.status) && new Date(session.expires_at).getTime() <= Date.now()) {
      const { error: expiryError } = await supabase
        .from('rfid_enrollment_sessions')
        .update({ status: 'expired' })
        .eq('id', session.id)
        .in('status', ['pending', 'scanned']);
      if (expiryError) return respond({ error: expiryError.message }, 500);
      return respond({ ok: true, status: 'expired', expires_at: session.expires_at });
    }
    if (body.action === 'cancel' && ['pending', 'scanned'].includes(session.status)) {
      const { error: cancelError } = await supabase
        .from('rfid_enrollment_sessions')
        .update({ status: 'cancelled', scanned_uid: null })
        .eq('id', session.id)
        .in('status', ['pending', 'scanned']);
      if (cancelError) return respond({ error: cancelError.message }, 500);
      return respond({ ok: true, status: 'cancelled' });
    }
    return respond({ ok: true, status: session.status, expires_at: session.expires_at, scanned_uid: session.scanned_uid });
  }

  if (body.action === 'complete') {
    if (!body.session_id) return respond({ error: 'Sesi pendaftaran tidak valid.' }, 400);
    const { data: session, error } = await supabase
      .from('rfid_enrollment_sessions')
      .select('id,user_id,status,expires_at,created_by,scanned_uid')
      .eq('id', body.session_id)
      .maybeSingle();
    if (error) return respond({ error: error.message }, 500);
    if (!session || session.created_by !== String(user.id)) return respond({ error: 'Sesi pendaftaran tidak ditemukan.' }, 404);
    if (session.status !== 'scanned') return respond({ error: 'Belum ada UID kartu yang terbaca.' }, 409);
    if (new Date(session.expires_at).getTime() <= Date.now()) {
      const { error: expiryError } = await supabase
        .from('rfid_enrollment_sessions')
        .update({ status: 'expired' })
        .eq('id', session.id)
        .eq('status', 'scanned');
      if (expiryError) return respond({ error: expiryError.message }, 500);
      return respond({ error: 'Waktu pendaftaran kartu habis.' }, 410);
    }
    const assigned = await assignUid(supabase, session.user_id, session.scanned_uid);
    if (assigned.error) return respond({ error: assigned.error }, assigned.status);
    const { error: completeError } = await supabase
      .from('rfid_enrollment_sessions')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('id', session.id)
      .eq('status', 'scanned');
    if (completeError) return respond({ error: completeError.message }, 500);
    return respond({ ok: true, user: assigned.user });
  }

  return respond({ error: 'Aksi tidak dikenali.' }, 400);
}

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return respond({ error: 'JSON tidak valid.' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return respond({ error: 'Permintaan tidak valid.' }, 400);

  try {
    const supabase = adminClient();
    const user = await authenticatedUser(supabase, req);
    if (!user) return respond({ error: 'Silakan masuk kembali.' }, 401);
    return await appAction(supabase, user, body);
  } catch (error) {
    console.error('[rfid/enrollment] error:', error);
    return respond({ error: 'Terjadi kesalahan pada server.' }, 500);
  }
}
