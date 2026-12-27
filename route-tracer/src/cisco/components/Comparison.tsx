import { useEffect, useState } from 'react';
import { fetchHistory } from '../../services/tracerouteService';
import type { TraceResult } from '../../types';
import { latencyStats, ms } from '../../utils/stats';
import type { SimRecord } from '../types';
import { deliveryText } from './ResultView';

/** Real traces come only from the backend history, so demo data can never appear here. */
export default function Comparison({ records }: { records: SimRecord[] }) {
  const [traces, setTraces] = useState<TraceResult[]>([]);
  const [error, setError] = useState('');
  const [traceId, setTraceId] = useState('');
  const [simId, setSimId] = useState('');
  useEffect(() => { fetchHistory().then(setTraces, (e: Error) => setError(e.message)); }, []);
  const trace = traces.find((t) => t.id === traceId) ?? traces[0];
  const sim = records.find((r) => r.id === simId) ?? records[0];
  const r = sim?.result;

  const simRtts = r?.hops.flatMap((h) => (h.rtt_ms === null || h.rtt_ms === undefined ? [] : [h.rtt_ms])) ?? [];
  const realPath = trace ? trace.hops.map((h) => h.ip ?? '*').join(' → ') || 'No hops' : '—';
  const simPath = r ? r.hops.map((h) => h.device ?? h.ip_address ?? '*').join(' → ') || 'No hops' : '—';
  const realIps = trace ? trace.hops.flatMap((h) => (h.ip ? [h.ip] : [])).join(', ') || 'None' : '—';
  const simIps = r ? r.hops.flatMap((h) => (h.ip_address ? [h.ip_address] : [])).join(', ') || 'None' : '—';
  const stats = latencyStats(trace?.hops ?? []);

  const rows = [
    ['Network source', trace ? 'This backend computer (actual)' : '—', r ? `Simulated device ${r.source_device}` : '—'],
    ['Destination', trace ? `${trace.destination}${trace.destinationIp ? ` (${trace.destinationIp})` : ''}` : '—', r ? `${r.destination_device}${r.destination_ip ? ` (${r.destination_ip})` : ''}` : '—'],
    ['Router path', realPath, simPath],
    ['Hop count', trace ? String(trace.hops.length) : '—', r ? String(r.hops.length) : '—'],
    ['IP addresses', realIps, simIps],
    ['RTT', trace ? `Measured: avg ${ms(stats.avg)}, max ${ms(stats.max)}` : '—', r ? (simRtts.length ? `Simulated by Packet Tracer: ${simRtts.map(ms).join(', ')}` : 'Not available in imported data') : '—'],
    ['Connectivity', trace ? (trace.status === 'completed' ? 'Destination reached' : `Destination not reached (${trace.status})`) : '—', r ? `${r.connectivity}; ${deliveryText(r).toLowerCase()}` : '—'],
    ['Data source', trace ? 'Scapy ICMP replies' : '—', r ? `Imported JSON${r.is_example ? ' (EXAMPLE DATA)' : ''}` : '—'],
  ];

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Real network and simulation, side by side</h2>
      <p className="text-sm text-muted">These are two different networks. The columns are shown together for study, and their values are never combined.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">Real traceroute (live history)</span>
          <select className="input" value={trace?.id ?? ''} disabled={!traces.length} onChange={(e) => setTraceId(e.target.value)}>
            {!traces.length && <option value="">No real traces yet</option>}
            {traces.map((t) => <option key={t.id} value={t.id}>{t.destination} · {new Date(t.startedAt).toLocaleString()}</option>)}
          </select>
        </label>
        <label><span className="label">Packet Tracer result (imported)</span>
          <select className="input" value={sim?.id ?? ''} disabled={!records.length} onChange={(e) => setSimId(e.target.value)}>
            {!records.length && <option value="">Nothing imported yet</option>}
            {records.map((x) => <option key={x.id} value={x.id}>{x.result.source_device} → {x.result.destination_device} · {new Date(x.imported_at).toLocaleString()}</option>)}
          </select>
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead><tr className="border-b border-line/30 text-xs text-muted"><th className="px-2 py-2">Information</th><th className="px-2">Real Traceroute</th><th className="px-2">Packet Tracer</th></tr></thead>
          <tbody>{rows.map(([k, a, b]) => <tr key={k} className="border-b border-line/15 align-top"><th className="px-2 py-2 font-medium">{k}</th><td className="break-all px-2 py-2">{a}</td><td className="break-all px-2 py-2">{b}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
