'use client';

import type { DataColumn, EntityId } from '@/types/crud';

type Props<T extends { id: EntityId }> = {
  columns: Array<DataColumn<T>>;
  rows: T[];
  status: 'loading' | 'ready' | 'error';
  emptyMessage: string;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  onRowClick?: (row: T) => void;
  sort?: { key: string; direction: 1 | -1 };
  onSort?: (key: string) => void;
  wrapperClassName?: string;
  tableClassName?: string;
  loadingMessage?: string;
  errorMessage?: string;
};

export default function DataTable<T extends { id: EntityId }>({
  columns,
  rows,
  status,
  emptyMessage,
  onEdit,
  onDelete,
  onRowClick,
  sort,
  onSort,
  wrapperClassName = 'card tbl-wrap',
  tableClassName = 'tbl',
  loadingMessage = 'Memuat data…',
  errorMessage = 'Data tidak bisa dimuat.',
}: Props<T>) {
  const hasActions = Boolean(onEdit || onDelete);
  const message = status === 'loading' ? loadingMessage : status === 'error' ? errorMessage : emptyMessage;

  return (
    <div className={wrapperClassName}>
      <table className={tableClassName}>
        <thead>
          <tr>
            {columns.map(column => (
              <th
                key={column.key}
                className={column.className}
                data-sort={onSort && column.sortable !== false ? column.key : undefined}
                data-dir={sort?.key === column.key ? sort.direction : undefined}
                onClick={onSort && column.sortable !== false ? () => onSort(column.key) : undefined}
              >
                {column.label}
              </th>
            ))}
            {hasActions && <th>Aksi</th>}
          </tr>
        </thead>
        <tbody>
          {status !== 'ready' || rows.length === 0 ? (
            <tr><td className="empty" colSpan={columns.length + Number(hasActions)}>{message}</td></tr>
          ) : rows.map(row => (
            <tr
              key={row.id}
              data-id={row.id}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? event => !((event.target as HTMLElement).closest('a,button')) && onRowClick(row) : undefined}
              onKeyDown={onRowClick ? event => event.key === 'Enter' && event.target === event.currentTarget && onRowClick(row) : undefined}
            >
              {columns.map(column => (
                <td key={column.key} className={column.className}>{column.render(row)}</td>
              ))}
              {hasActions && (
                <td className="c-act">
                  {onEdit && <button type="button" className="btn ghost" onClick={() => onEdit(row)}>Edit</button>}
                  {onDelete && <button type="button" className="btn ghost del" onClick={() => onDelete(row)}>Hapus</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
