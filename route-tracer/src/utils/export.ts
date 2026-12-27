import type { TraceResult } from '../types';

// Quote every cell and neutralise spreadsheet formulas in server or user text.
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export function downloadCsv(result: TraceResult) {
  const source = result.source === 'demo' ? 'ILLUSTRATIVE DEMO DATA' : 'Backend measurement';
  const header = ['Data source', 'Destination', 'Started', 'Hop', 'TTL', 'IP address', 'Hostname', 'ICMP type', 'ICMP code', 'RTT (ms)', 'Status'];
  const rows = result.hops.map((h) => [source, result.destination, result.startedAt, h.hop, h.ttl, h.ip, h.hostname, h.icmpType, h.icmpCode, h.rtt, h.status]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${result.source}-trace-${result.destination.replace(/[^a-z0-9.-]/gi, '_')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
