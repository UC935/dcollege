'use client';
import { useEffect, useRef, useState } from 'react';
import Modal from '@/components/ui/Modal';
import { subscribe } from '@/services/ui-events';

/* Menampilkan toast dan dialog konfirmasi yang dipicu toast()/ask() dari lib/ui.js */
export default function UiHost() {
  const [toasts, setToasts] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const seq = useRef(0);

  useEffect(
    () =>
      subscribe(e => {
        if (e.kind === 'toast') {
          const id = ++seq.current;
          setToasts(t => [...t, { id, msg: e.msg, type: e.type }]);
          setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), e.type === 'err' ? 6000 : 3000);
        } else if (e.kind === 'ask') {
          setConfirm(e);
        }
      }),
    [],
  );

  const answer = v => {
    confirm?.resolve(v);
    setConfirm(null);
  };

  return (
    <>
      <div id="toasts" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={'toast' + (t.type === 'err' ? ' err' : '')}>
            {t.msg}
          </div>
        ))}
      </div>
      {confirm && (
        <Modal className="dlg" onClose={() => answer(false)}>
          <p>{confirm.msg}</p>
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => answer(false)}>Batal</button>
            <button type="button" className="btn danger" onClick={() => answer(true)}>{confirm.ok}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
