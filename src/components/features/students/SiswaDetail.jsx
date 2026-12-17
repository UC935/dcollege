'use client';
import Icon from '@/components/ui/Icon';
import Modal from '@/components/ui/Modal';
import { db } from '@/services/supabase';
import { TABLE } from '@/lib/constants';
import { fmtDate, fmtPhone, kelasOf, rupiah, tel } from '@/utils/format';
import { FEES } from '@/lib/student-config';
import { plansOf, planText } from '@/utils/student-helpers';
import { ask, toast } from '@/services/ui-events';

const Item = ({ l, v, w, children }) => {
  const content = children !== undefined ? children : v == null || String(v).trim() === '' ? null : String(v);
  return (
    <div className={w ? 'w' : undefined}>
      <dt>{l}</dt>
      <dd>{content || <span className="muted">-</span>}</dd>
    </div>
  );
};
const Sect = ({ t, children }) => (
  <section className="vsec">
    <h3>{t}</h3>
    {children}
  </section>
);
const fmtDay = v => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
  return m ? fmtDate(new Date(+m[1], m[2] - 1, +m[3])) : '';
};
const Wa = ({ v }) => {
  const t = tel(v);
  return t ? (
    <a className="lnk" href={`https://wa.me/62${t.slice(1)}`} target="_blank" rel="noopener noreferrer" title="Hubungi lewat WhatsApp">{fmtPhone(t)}</a>
  ) : null;
};

/* Tampilan review siswa: satu-satunya tempat tombol Edit & Hapus */
export default function SiswaDetail({ s, rfid, rfidLoadError, onClose, onEdit, onDeleted }) {
  const k = kelasOf(s);
  const fee = s.rincian_biaya || {};
  const plans = plansOf(s);
  const prog = String(s.pilihan_program_bimbel || '').replace(/^LAINNYA:\s*/, 'Lainnya: ');
  const ttl = [s.tempat_lahir, fmtDay(s.tanggal_lahir)].filter(Boolean).join(', ');
  const bill = FEES.filter(([key]) => fee[key]?.jumlah || fee[key]?.keterangan);

  const parent = (p, l) => (
    <>
      <Item l={`Nama ${l}`} v={s[`nama_${p}`]} />
      <Item l={`Pekerjaan ${l}`} v={s[`pekerjaan_${p}`]} />
      <Item l={`Nomor ponsel ${l}`}><Wa v={s[`nomor_ponsel_${p}`]} /></Item>
      <Item l={`Pendidikan terakhir ${l}`} v={s[`pendidikan_terakhir_${p}`]} />
    </>
  );

  async function del() {
    if (!(await ask(`Hapus data ${s.nama_lengkap}? Data diarsipkan dan masih bisa dipulihkan oleh admin database.`))) return;
    const { error } = await db.from(TABLE).update({ deleted_at: new Date().toISOString() }).eq('id', s.id);
    if (error) return toast(error.message, 'err');
    toast('Pelajar dihapus');
    onDeleted();
  }

  return (
    <Modal className="drawer" label="Detail pelajar" onClose={onClose}>
      <div className="df">
        <header className="dh">
          <div className="vh">
            <span className="av lg">{(s.nama_lengkap || '?').trim().slice(0, 1).toUpperCase()}</span>
            <div>
              <h2>{s.nama_lengkap || '-'}</h2>
              <small>{[k, s.nama_kelas, prog].filter(Boolean).join(' · ') || 'Belum ada program'}</small>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="db">
          <Sect t="Data pelajar">
            <dl className="kv">
              <Item l="Nama lengkap" v={s.nama_lengkap} />
              <Item l="Nama panggilan" v={s.nama_panggilan} />
              <Item l="Jenis kelamin" v={s.jenis_kelamin} />
              <Item l="Agama" v={s.agama} />
              <Item l="Tempat, tanggal lahir" v={ttl} />
              <Item l="Tinggi / berat" v={[s.tinggi_badan && s.tinggi_badan + ' cm', s.berat_badan && s.berat_badan + ' kg'].filter(Boolean).join(' / ')} />
              <Item l="Asal sekolah" v={s.asal_sekolah} />
              <Item l="Kartu RFID" v={rfidLoadError ? 'Tidak dapat dimuat' : rfid?.rfid_uid ? `${rfid.rfid_uid} · ${rfid.active ? 'Aktif' : 'Nonaktif'}` : 'Belum terdaftar'} />
              <Item l="Nomor ponsel"><Wa v={s.nomor_ponsel} /></Item>
              <Item l="Instagram">
                {s.instagram ? (
                  <a className="lnk" href={`https://instagram.com/${encodeURIComponent(String(s.instagram).replace(/^@/, ''))}`} target="_blank" rel="noopener noreferrer">{s.instagram}</a>
                ) : null}
              </Item>
              <Item l="Rekomendasi" v={s.rekomendasi} />
              <Item l="Alamat" v={s.alamat_siswa} w />
            </dl>
          </Sect>
          <Sect t="Orang tua">
            <dl className="kv">
              {parent('ayah', 'ayah')}
              {parent('ibu', 'ibu')}
              <Item l="Alamat orang tua" v={s.alamat_orangtua} w />
            </dl>
          </Sect>
          <Sect t="Program">
            <dl className="kv">
              <Item l="No. Registrasi" v={s.no_registrasi} />
              <Item l="Tanggal pendaftaran" v={fmtDate(s.tanggal_pendaftaran, true)} />
              <Item l="Tingkat Kelas" v={k} />
              <Item l="Program" v={prog} />
              <Item l="Keterangan program & fasilitas" v={s.keterangan_program_bimbel} w />
            </dl>
          </Sect>
          {plans.length > 0 && (
            <Sect t="Rencana tes">
              <dl className="kv">
                {plans.map((p, i) => <Item key={i} l={`Rencana tes ${i + 1}`} v={planText(p)} w />)}
              </dl>
            </Sect>
          )}
          <Sect t="Kelas & fasilitas">
            <dl className="kv">
              <Item l="Nama Kelas" v={s.nama_kelas} />
              <Item l="Fasilitas" w>
                <span className={'pill' + (s.sudah_fasilitas ? ' ok' : '')}>{s.sudah_fasilitas ? '✓ Sudah mendapatkan fasilitas' : 'Belum mendapatkan fasilitas'}</span>
              </Item>
            </dl>
          </Sect>
          <Sect t="Rincian biaya">
            <table className="bill">
              <tbody>
                {bill.map(([key, l]) => (
                  <tr key={key}>
                    <td>{l}{fee[key].keterangan ? <small>{fee[key].keterangan}</small> : null}</td>
                    <td>{rupiah(fee[key].jumlah)}</td>
                  </tr>
                ))}
                <tr className="t"><td>Total</td><td>{rupiah(fee.total)}</td></tr>
              </tbody>
            </table>
          </Sect>
        </div>
        <footer className="dfoot">
          <button type="button" className="btn ghost del" onClick={del}><Icon name="trash" size={16} />Hapus</button>
          <button type="button" className="btn" onClick={onEdit}><Icon name="edit" size={16} />Edit</button>
        </footer>
      </div>
    </Modal>
  );
}
