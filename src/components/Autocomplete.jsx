'use client';
import { Fragment, useEffect, useId, useRef, useState } from 'react';

/* Input teks dengan saran di bawahnya; teks bebas tetap boleh.
   getList() mengembalikan array string. Mengetik "SMA " cocok dengan semua nama yang punya kata
   berawalan "sma" (SMAN 1 JAMBI, SMA XAVERIUS 1 JAMBI, ...). Beberapa kata harus muncul berurutan.
   Urutan seri mengikuti urutan list yang diberikan, jadi taruh nama yang paling umum di depan. */

const words = t => t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function rank(name, tokens) {
  // makin kecil makin bagus; null = tidak cocok
  const w = words(name);
  const hit = new Map();
  let score = 0;
  let from = 0;
  for (const t of tokens) {
    const i = w.findIndex((x, j) => j >= from && x.startsWith(t));
    if (i < 0) return null;
    hit.set(i, t.length);
    score += i;
    from = i + 1;
  }
  return { score, hit };
}

function Marked({ name, hit }) {
  let wi = -1;
  return name.split(/([A-Za-z0-9]+)/).map((p, k) => {
    if (k % 2 === 0) return p;
    wi++;
    const n = hit.get(wi);
    return n ? (
      <Fragment key={k}>
        <mark>{p.slice(0, n)}</mark>
        {p.slice(n)}
      </Fragment>
    ) : (
      p
    );
  });
}

export default function Autocomplete({ value, onChange, getList, max = 50, ...inputProps }) {
  const id = useId();
  const boxRef = useRef(null);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState(-1);

  const close = () => {
    setOpen(false);
    setCur(-1);
  };

  function search(v) {
    const text = v.trim();
    const tokens = words(text);
    if (!tokens.length) return [];
    const found = getList()
      .map((n, i) => [n, rank(n, tokens), i])
      .filter(x => x[1])
      .sort((a, b) => a[1].score - b[1].score || a[2] - b[2]) // kata cocok lebih awal dulu, lalu urutan list
      .slice(0, max);
    if (!found.length || (found.length === 1 && found[0][0].toLowerCase() === text.toLowerCase())) return [];
    return found;
  }

  function refresh(v) {
    const found = search(v);
    if (!found.length) return close();
    setItems(found);
    setOpen(true);
    setCur(-1);
    if (boxRef.current) boxRef.current.scrollTop = 0;
  }

  function pick(i) {
    if (!items[i]) return;
    onChange(items[i][0]);
    close();
  }

  useEffect(() => {
    if (cur >= 0) boxRef.current?.children[cur]?.scrollIntoView({ block: 'nearest' });
  }, [cur]);

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const down = e.key === 'ArrowDown';
      if (!open) {
        const found = search(value);
        if (!found.length) return;
        e.preventDefault();
        setItems(found);
        setOpen(true);
        setCur(down ? 0 : found.length - 1);
        return;
      }
      if (!items.length) return;
      e.preventDefault();
      setCur(down ? (cur + 1) % items.length : cur < 0 ? items.length - 1 : (cur - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' && open && cur >= 0) {
      e.preventDefault();
      pick(cur);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation(); // tutup daftar saja, jangan menutup drawer
      close();
    }
  }

  return (
    <>
      <input
        {...inputProps}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={id}
        aria-expanded={open}
        onChange={e => {
          onChange(e.target.value);
          refresh(e.target.value);
        }}
        onFocus={() => refresh(value)}
        onBlur={() => setTimeout(close, 120)}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div className="ac" id={id} ref={boxRef} role="listbox" onMouseDown={e => e.preventDefault()}>
          {items.map(([n, r], i) => (
            <div key={n} role="option" aria-selected={i === cur} onClick={() => pick(i)}>
              <Marked name={n} hit={r.hit} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
