import type { ReactNode } from 'react';

export type EntityId = string | number;

export type DataField<T extends object = Record<string, unknown>> = {
  name: keyof T & string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'date' | 'time' | 'number' | 'textarea' | 'select' | 'checkbox';
  required?: boolean;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  full?: boolean;
  readOnly?: boolean;
  render?: (props: {
    value: unknown;
    disabled: boolean;
    onChange: (value: unknown) => void;
  }) => ReactNode;
};

export type DataColumn<T> = {
  key: string;
  label: string;
  className?: string;
  sortable?: boolean;
  render: (row: T) => ReactNode;
};

export type CrudConfig<T extends { id: EntityId }> = {
  title: string;
  singular: string;
  searchFields: Array<keyof T & string>;
  fields: DataField<T>[];
  columns: Array<DataColumn<T>>;
  load: () => Promise<T[]>;
  save: (values: Partial<T>, existing: T | null) => Promise<void>;
  remove: (row: T) => Promise<void>;
  defaults?: Partial<T>;
  searchPlaceholder?: string;
  emptyMessage?: string;
  getSearchText?: (row: T) => string;
  confirmRemove?: (row: T) => string;
};
