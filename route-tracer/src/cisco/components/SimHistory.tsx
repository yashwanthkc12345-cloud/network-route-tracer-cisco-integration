import { Eye, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '../../components/ui';
import { useApp } from '../../state/AppContext';
import { deleteSimulation } from '../api';
import type { SimRecord, Topology } from '../types';
import ResultView from './ResultView';

export default function SimHistory({ records, error, refresh, topology, showOnMap }: { records: SimRecord[]; error: string; refresh: () => Promise<void>; topology: Topology; showOnMap: (id: string) => void }) {
  const { notify } = useApp();
  const [open, setOpen] = useState('');
  const [confirm, setConfirm] = useState('');
  const record = records.find((r) => r.id === open);
  const remove = async (id: string) => {
    if (confirm !== id) return setConfirm(id);
    try { await deleteSimulation(id); notify('Simulation result deleted.', 'success'); }
    catch (e) { notify((e as Error).message, 'error'); }
    setConfirm('');
    await refresh();
  };
  return (
    <>
      <section className="card overflow-x-auto">
        <div className="mb-2 flex items-center justify-between gap-2"><h2 className="font-semibold">Imported results</h2><button className="btn" onClick={refresh}><RefreshCw size={16} /> Refresh</button></div>
        {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
        {!records.length && !error && <p className="text-sm text-muted">Nothing imported yet. Real traceroute history is separate, on the History page.</p>}
        {!!records.length && (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead><tr className="border-b border-line/30 text-xs text-muted">{['Path', 'Imported', 'Hops', 'Connectivity', 'File', 'Actions'].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className="border-b border-line/15">
                  <td className="px-2 py-1 font-medium">{r.result.source_device} → {r.result.destination_device}{r.result.is_example && <span className="ml-2 text-xs text-amber-500">Example</span>}</td>
                  <td className="px-2">{new Date(r.imported_at).toLocaleString()}</td><td className="px-2">{r.result.hops.length}</td>
                  <td className="px-2"><StatusBadge status={r.result.connectivity === 'success' ? 'success' : 'failed'} /></td>
                  <td className="px-2">{r.filename}</td>
                  <td className="whitespace-nowrap px-2">
                    <button className="icon-btn" aria-label={`View ${r.filename}`} title="View" onClick={() => setOpen(r.id)}><Eye size={16} /></button>
                    <button className="btn !px-2 !py-1 !text-xs" onClick={() => showOnMap(r.id)}>Show on map</button>
                    <button className="icon-btn" aria-label={`Delete ${r.filename}`} title="Delete" onClick={() => remove(r.id)} onBlur={() => setConfirm('')}><Trash2 size={16} />{confirm === r.id && <span className="ml-1 text-xs text-rose-500">Confirm</span>}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {record && <ResultView record={record} topology={topology} />}
    </>
  );
}
