'use client';

import type { DataField } from '@/types/crud';

type Props<T extends object> = {
  field: DataField<T>;
  value: unknown;
  disabled?: boolean;
  onChange: (value: unknown) => void;
};

export default function FieldRenderer<T extends object>({ field, value, disabled = false, onChange }: Props<T>) {
  const isDisabled = disabled || field.readOnly === true;
  const control = field.render
    ? field.render({ value, disabled: isDisabled, onChange })
    : field.type === 'textarea'
      ? <textarea value={String(value ?? '')} placeholder={field.placeholder} required={field.required} disabled={isDisabled} onChange={event => onChange(event.target.value)} />
      : field.type === 'select'
        ? (
          <select value={String(value ?? '')} required={field.required} disabled={isDisabled} onChange={event => onChange(event.target.value)}>
            <option value="">Pilih {field.label.toLowerCase()}</option>
            {(field.options || []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )
        : field.type === 'checkbox'
          ? <input type="checkbox" checked={Boolean(value)} disabled={isDisabled} onChange={event => onChange(event.target.checked)} />
          : <input
              type={field.type || 'text'}
              value={String(value ?? '')}
              placeholder={field.placeholder}
              required={field.required}
              disabled={isDisabled}
              onChange={event => onChange(field.type === 'number' ? event.target.value : event.target.value)}
            />;

  if (field.render) return <>{control}</>;

  return (
    <label className={field.full ? 'full' : undefined}>
      {field.label}
      {control}
    </label>
  );
}
