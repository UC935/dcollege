import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TZ_OFFSET_MIN = Number(process.env.TZ_OFFSET_MINUTES ?? 420);
const MIN_GAP_SEC = Number(process.env.MIN_GAP_SECONDS ?? 60);

const reply = (body, status = 200) => NextResponse.json(body, { status });

const reject = (status = 200, message) =>
  reply({ buzzer: "long_beep", ...(message ? { message } : {}) }, status);

// "HH:MM[:SS]" -> menit sejak 00:00
function toMinutes(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export async function POST(req) {
  try {
    // 1. Parse body
    const body = await req.json().catch(() => null);
    if (!body) return reject(400, "Invalid JSON");

    const { device_key, rfid_uid, tapped_at } = body;

    // 2. Validasi device key
    if (!process.env.DEVICE_SECRET_KEY || device_key !== process.env.DEVICE_SECRET_KEY) {
      return reject(401, "Unauthorized");
    }
    const uid = String(rfid_uid || "").trim().replace(/[\s:-]/g, "").toUpperCase();
    if (!/^(?:[0-9A-F]{2}){2,16}$/.test(uid)) return reject(400, "rfid_uid invalid");

    // 3. Supabase client (service role -> bypass RLS)
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    // 4. Cari user
    const { data: user, error: userErr } = await supabase
      .from("users")
      .select("id, nama, active")
      .ilike("rfid_uid", uid)
      .maybeSingle();

    if (userErr) throw userErr;
    if (!user) {
      const { data: session, error: sessionErr } = await supabase
        .from("rfid_enrollment_sessions")
        .select("id")
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (sessionErr) throw sessionErr;
      if (session) {
        const { data: captured, error: captureErr } = await supabase
          .from("rfid_enrollment_sessions")
          .update({ status: "scanned", scanned_uid: uid })
          .eq("id", session.id)
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString())
          .select("id")
          .maybeSingle();
        if (captureErr) throw captureErr;
        if (captured) {
          return reply({
            buzzer: "short_beep",
            message: "UID terbaca. Selesaikan pendaftaran di halaman admin.",
          });
        }
      }
      return reject(200, "User not found / inactive");
    }
    if (!user.active) return reject(200, "User not found / inactive");

    // Waktu tap (fallback ke waktu server jika tapped_at tidak valid)
    let tapped = tapped_at ? new Date(tapped_at) : new Date();
    if (isNaN(tapped.getTime())) tapped = new Date();

    // Konversi ke waktu lokal (geser offset, lalu baca komponen UTC)
    const local = new Date(tapped.getTime() + TZ_OFFSET_MIN * 60_000);
    const dateStr = local.toISOString().slice(0, 10); // YYYY-MM-DD lokal
    const nowMin =
      local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60;

    // 5. Ambil shift & absensi hari ini
    const [{ data: shifts, error: shiftErr }, { data: todays, error: attErr }] =
      await Promise.all([
        supabase.from("shifts").select("*").order("start_time", { ascending: true }),
        supabase.from("attendances").select("*").eq("user_id", user.id).eq("date", dateStr),
      ]);
    if (shiftErr) throw shiftErr;
    if (attErr) throw attErr;
    if (!shifts || shifts.length === 0) return reject(200, "No shifts configured");

    // Shift yang jendelanya mencakup waktu tap: [start - tol, end + tol]
    const candidates = shifts.filter((s) => {
      const startMin = toMinutes(s.start_time);
      const endMin = toMinutes(s.end_time);
      return nowMin >= startMin - s.tolerance_minutes && nowMin <= endMin + s.tolerance_minutes;
    });
    if (candidates.length === 0) return reject(200, "Outside any shift window");

    const attByShift = new Map((todays ?? []).map((a) => [a.shift_id, a]));

    // Prioritas: (1) shift dengan check-in terbuka -> checkout,
    // (2) shift tanpa absensi -> checkin, (3) sisanya sudah lengkap.
    const openShift = candidates.find((s) => {
      const a = attByShift.get(s.id);
      return a && a.checkin_at && !a.checkout_at;
    });
    const freshShift = candidates.find((s) => !attByShift.has(s.id));

    // ---- CHECK-OUT ----
    if (openShift) {
      const att = attByShift.get(openShift.id);

      const gapSec = (tapped.getTime() - new Date(att.checkin_at).getTime()) / 1000;
      if (gapSec < MIN_GAP_SEC) return reject(200, "Double tap");

      // ontimeOutLimit = end_time + tolerance
      const ontimeOutLimit = toMinutes(openShift.end_time) + openShift.tolerance_minutes;
      const isLate = nowMin > ontimeOutLimit;

      const { error } = await supabase
        .from("attendances")
        .update({
          checkout_at: tapped.toISOString(),
          checkout_status: isLate ? "late" : "ontime",
        })
        .eq("id", att.id)
        .is("checkout_at", null); // guard race condition
      if (error) throw error;

      return reply({
        action: "checkout",
        nama: user.nama,
        shift: openShift.nama_shift,
        status: isLate ? "late" : "ontime",
        buzzer: isLate ? "medium_beep" : "short_beep",
      });
    }

    // ---- CHECK-IN ----
    if (freshShift) {
      // ontimeInLimit = start_time + tolerance
      const ontimeInLimit = toMinutes(freshShift.start_time) + freshShift.tolerance_minutes;
      const isLate = nowMin > ontimeInLimit;

      const { error } = await supabase.from("attendances").insert({
        user_id: user.id,
        shift_id: freshShift.id,
        date: dateStr,
        checkin_at: tapped.toISOString(),
        checkin_status: isLate ? "late" : "ontime",
      });
      if (error) throw error; // termasuk pelanggaran unique (tap ganda)

      return reply({
        action: "checkin",
        nama: user.nama,
        shift: freshShift.nama_shift,
        status: isLate ? "late" : "ontime",
        buzzer: isLate ? "medium_beep" : "short_beep",
      });
    }

    // ---- Sudah lengkap ----
    return reject(200, "Attendance already complete");
  } catch (err) {
    console.error("[attendance/tap] error:", err);
    return reject(200, "Server error");
  }
}