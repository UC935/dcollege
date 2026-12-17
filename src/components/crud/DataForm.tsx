'use client';

import { useState, type FormEvent } from 'react';
import type { DataField, EntityId } from '@/types/crud';
import FieldRenderer from './FieldRenderer';

type Props<T extends { id: EntityId }> = {
  fields: DataField<T>[];
  initialValue: T | null;
  defaults?: Partial<T>;
  title: string;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (values: Partial<T>) => Promise<void>;
};

export default function DataForm<T extends { id: EntityId }>({
  fields,
  initialValue,
  defaults,
  title,
  saving = false,
  onCancel,
  onSubmit,
}: Props<T>) {
  const [values, setValues] = useState<Partial<T>>(() => ({
    ...defaults,
    ...initialValue,
  }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(values);
  }

  return (
    <form className="df" onSubmit={submit}>
      <header className="dh">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Tutup" disabled={saving} onClick={onCancel}>×</button>
      </header>
      <div className="db">
        <div className="fg">
          {fields.map(field => (
            <FieldRenderer
              key={field.name}
              field={field}
              value={values[field.name]}
              disabled={saving}
              onChange={value => setValues(current => ({ ...current, [field.name]: value }))}
            />
          ))}
        </div>
      </div>
      <footer className="ff">
        <button type="button" className="btn ghost" disabled={saving} onClick={onCancel}>Batal</button>
        <button type="submit" className="btn" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
      </footer>
    </form>
  );
}
