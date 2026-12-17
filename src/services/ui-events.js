/* toast() dan ask() bisa dipanggil dari mana saja (event handler). Tampilannya dirender oleh
   components/UiHost.jsx yang dipasang sekali di app/layout.jsx. */
const listeners = new Set();
const emit = e => listeners.forEach(l => l(e));

export const subscribe = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function toast(msg, type = 'ok') {
  emit({ kind: 'toast', msg, type });
}

/* Dialog konfirmasi → Promise<boolean> */
export function ask(msg, ok = 'Hapus') {
  return new Promise(resolve => emit({ kind: 'ask', msg, ok, resolve }));
}
