'use client';

import Modal from '@/components/ui/Modal';
import type { CrudConfig, EntityId } from '@/types/crud';
import DataForm from './DataForm';

type Props<T extends { id: EntityId }> = {
  config: CrudConfig<T>;
  value: T | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: Partial<T>) => Promise<void>;
  mode?: 'form' | 'view';
  onEdit?: () => void;
  onDelete?: () => void;
};

export default function DataDialog<T extends { id: EntityId }>({
  config,
  value,
  saving,
  onClose,
  onSubmit,
  mode = 'form',
  onEdit,
  onDelete,
}: Props<T>) {
  if (mode === 'view' && value) {
    const headingField = config.searchFields[0];
    const heading = headingField ? String(value[headingField] ?? config.title) : config.title;
    return (
      <Modal className="drawer" label={`Detail ${config.singular}`} onClose={onClose}>
        <div className="df">
          <header className="dh">
            <div>
              <h2>{heading}</h2>
              <small>{config.singular}</small>
            </div>
            <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}>×</button>
          </header>
          <div className="db">
            <section className="vsec">
              <h3>Detail {config.singular}</h3>
              <dl className="kv">
                {config.fields.map(field => {
                  const raw = value[field.name];
                  const display = Array.isArray(raw) ? raw.join(', ') : typeof raw === 'boolean' ? (raw ? 'Aktif' : 'Tidak aktif') : String(raw ?? '-');
                  return <div key={field.name}><dt>{field.label}</dt><dd>{display || <span className="muted">-</span>}</dd></div>;
                })}
              </dl>
            </section>
          </div>
          <footer className="dfoot">
            {onDelete && <button type="button" className="btn ghost del" onClick={onDelete}>Hapus</button>}
            <button type="button" className="btn" onClick={onEdit}>Edit</button>
          </footer>
        </div>
      </Modal>
    );
  }

  return (
    <Modal className="drawer" label={`${value ? 'Edit' : 'Tambah'} ${config.singular}`} onClose={() => !saving && onClose()}>
      <DataForm
        fields={config.fields}
        initialValue={value}
        defaults={config.defaults}
        title={`${value ? 'Edit' : 'Tambah'} ${config.singular}`}
        saving={saving}
        onCancel={onClose}
        onSubmit={onSubmit}
      />
    </Modal>
  );
}
