'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CrudConfig, EntityId } from '@/types/crud';
import { toast } from '@/services/ui-events';
import DataDialog from './DataDialog';
import DataTable from './DataTable';

type Props<T extends { id: EntityId }> = {
  config: CrudConfig<T>;
};

export default function CrudPage<T extends { id: EntityId }>({ config }: Props<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<T | null | undefined>();
  const [viewing, setViewing] = useState<T | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setRows(await config.load());
      setStatus('ready');
    } catch (error) {
      setStatus('error');
      toast(`Gagal memuat ${config.title.toLowerCase()}: ${error instanceof Error ? error.message : String(error)}`, 'err');
    }
  }, [config]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return rows;
    return rows.filter(row => {
      const text = config.getSearchText
        ? config.getSearchText(row)
        : config.searchFields.map(field => String(row[field] ?? '')).join(' ');
      return text.toLocaleLowerCase().includes(needle);
    });
  }, [config, query, rows]);

  async function save(values: Partial<T>) {
    setSaving(true);
    try {
      await config.save(values, editing || null);
      setEditing(undefined);
      toast(editing ? 'Perubahan disimpan' : `${config.singular} ditambahkan`);
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: T): Promise<boolean> {
    if (!window.confirm(config.confirmRemove?.(row) || `Hapus ${config.singular.toLowerCase()} ini?`)) return false;
    try {
      await config.remove(row);
      toast(`${config.singular} dihapus`);
      await load();
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), 'err');
      return false;
    }
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>{config.title}</h1>
          <p className="muted">{status === 'loading' ? 'Memuat data…' : `${filtered.length} ${config.title.toLowerCase()}`}</p>
        </div>
        <button type="button" className="btn" onClick={() => setEditing(null)}>Tambah {config.singular.toLowerCase()}</button>
      </div>
      <div className="toolbar">
        <div className="search">
          <input
            type="search"
            aria-label={`Cari ${config.title.toLowerCase()}`}
            placeholder={config.searchPlaceholder || `Cari ${config.title.toLowerCase()}…`}
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </div>
        <button type="button" className="icon-btn" aria-label="Muat ulang" onClick={() => void load()}>↻</button>
      </div>
      <DataTable
        columns={config.columns}
        rows={filtered}
        status={status}
        emptyMessage={config.emptyMessage || `Belum ada ${config.title.toLowerCase()}.`}
        onEdit={row => setEditing(row)}
        onDelete={row => void remove(row)}
        onRowClick={setViewing}
      />
      {viewing && (
        <DataDialog
          config={config}
          value={viewing}
          mode="view"
          saving={false}
          onClose={() => setViewing(null)}
          onSubmit={save}
          onEdit={() => {
            setEditing(viewing);
            setViewing(null);
          }}
          onDelete={() => {
            void remove(viewing).then(removed => removed && setViewing(null));
          }}
        />
      )}
      {editing !== undefined && (
        <DataDialog
          config={config}
          value={editing}
          saving={saving}
          onClose={() => setEditing(undefined)}
          onSubmit={save}
        />
      )}
    </>
  );
}
