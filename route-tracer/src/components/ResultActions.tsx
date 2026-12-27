import { Download, RefreshCw, Trash2 } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { downloadCsv } from '../utils/export';

export default function ResultActions() {
  const { result, running, start, clear } = useApp();
  return (
    <>
      <button className="btn" disabled={!result || running} title="Run the same trace again using the current data source"
        onClick={() => result && start({ destination: result.destination, ipVersion: result.ipVersion, maxHops: result.maxHops }, result.scenario ?? 'healthy')}>
        <RefreshCw size={16} /> Refresh
      </button>
      <button className="btn" disabled={!result?.hops.length} onClick={() => result && downloadCsv(result)}><Download size={16} /> Export CSV</button>
      <button className="btn" disabled={!result} onClick={clear}><Trash2 size={16} /> Clear Results</button>
    </>
  );
}
