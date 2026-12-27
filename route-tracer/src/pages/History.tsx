import { Eye, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState, PageHeader, SourceBanner, StatusBadge } from '../components/ui';
import { useApp } from '../state/AppContext';
import { latencyStats, ms } from '../utils/stats';

export default function History() {
  const { mode, records, setHistory, removeRecord, refreshHistory, historyLoading, historyError, open, notify } = useApp();
  const navigate = useNavigate();
  const [confirmAll, setConfirmAll] = useState(false);
  const live = mode === 'live';
  const loading = live && historyLoading;
  const error = live ? historyError : null;

  useEffect(() => { if (live) refreshHistory(); }, [live, refreshHistory]);

  return (
    <>
      <PageHeader title="History" subtitle={live ? 'Stored in the backend SQLite database (latest 100)' : 'Demo runs stored in this browser (latest 50)'}>
        {live
          ? <button className="btn" disabled={loading} onClick={() => refreshHistory()}><RefreshCw size={16} /> Refresh</button>
          : <button className="btn" disabled={!records.length} onBlur={() => setConfirmAll(false)}
              onClick={() => { if (!confirmAll) return setConfirmAll(true); setHistory([]); setConfirmAll(false); notify('Demo history cleared.', 'success'); }}>
              <Trash2 size={16} /> {confirmAll ? 'Click again to confirm' : 'Clear all history'}
            </button>}
      </PageHeader>
      <SourceBanner source={mode} />
      {loading && <p className="card flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" /> Loading history…</p>}
      {error && <p role="alert" className="card !border-rose-500 text-sm">{error}</p>}
      {!loading && !error && !records.length && (
        <EmptyState title="No history yet" text="Completed, stopped and failed traces appear here."><Link to="/tracer" className="btn btn-primary">Start a trace</Link></EmptyState>
      )}
      {!!records.length && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead><tr className="border-b border-line/30 text-xs text-muted">
              {['Destination hostname', 'Destination IP', 'Date and time', 'Hops', 'Avg latency', 'Status', 'Actions'].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}
            </tr></thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className="border-b border-line/15">
                  <td className="px-2 py-2 font-medium">{r.destination}</td>
                  <td className="px-2 font-mono text-xs">{r.destinationIp ?? '—'}</td>
                  <td className="px-2">{new Date(r.startedAt).toLocaleString()}</td>
                  <td className="px-2">{r.hops.length}</td>
                  <td className="px-2">{ms(latencyStats(r.hops).avg)}</td>
                  <td className="px-2"><StatusBadge status={r.status} /></td>
                  <td className="whitespace-nowrap px-2">
                    <button className="icon-btn" title="View this trace" aria-label={`View ${r.destination}`} onClick={() => { open(r); navigate('/hops'); }}><Eye size={16} /></button>
                    <button className="icon-btn" title="Delete record" aria-label={`Delete ${r.destination}`} onClick={() => removeRecord(r)}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
