import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, Search } from 'lucide-react';
import { useState } from 'react';
import type { Hop } from '../types';
import { CopyButton, StatusBadge } from './ui';

const COLUMNS: { key: keyof Hop; label: string; help?: string }[] = [
  { key: 'hop', label: 'Hop Number' },
  { key: 'ttl', label: 'TTL', help: 'Time To Live (IPv6: Hop Limit)' },
  { key: 'ip', label: 'IP Address' },
  { key: 'hostname', label: 'Hostname' },
  { key: 'icmpType', label: 'ICMP Type', help: 'IPv4: 11 Time Exceeded, 0 Echo Reply. IPv6: 3 and 129.' },
  { key: 'icmpCode', label: 'ICMP Code' },
  { key: 'rtt', label: 'RTT (ms)', help: 'Round Trip Time' },
  { key: 'status', label: 'Status' },
];

export default function HopTable({ hops, loading }: { hops: Hop[]; loading: boolean }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: keyof Hop; asc: boolean }>({ key: 'hop', asc: true });
  const q = query.trim().toLowerCase();
  const rows = hops
    .filter((h) => !q || COLUMNS.some((c) => String(h[c.key] ?? '').toLowerCase().includes(q)))
    .sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // blanks last
      return String(x).localeCompare(String(y), undefined, { numeric: true }) * (sort.asc ? 1 : -1);
    });

  return (
    <section className="card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Hop details</h2>
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Search hops</span>
          <Search size={15} className="absolute left-3 top-2.5 text-muted" />
          <input className="input !pl-9" placeholder="Search hops" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-line/30 text-xs text-muted">
              {COLUMNS.map((c) => {
                const active = sort.key === c.key;
                const Icon = !active ? ArrowUpDown : sort.asc ? ArrowUp : ArrowDown;
                return (
                  <th key={c.key} className="px-2 py-2" aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
                    <button className="flex items-center gap-1 whitespace-nowrap hover:text-ink" title={c.help ?? `Sort by ${c.label}`} onClick={() => setSort({ key: c.key, asc: active ? !sort.asc : true })}>
                      {c.label} <Icon size={12} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.hop} className="fade-in border-b border-line/15 hover:bg-line/10">
                <td className="px-2 py-2">{h.hop}</td>
                <td className="px-2">{h.ttl}</td>
                <td className="px-2 font-mono text-xs">{h.ip ? <span className="flex items-center gap-1">{h.ip}<CopyButton text={h.ip} /></span> : '*'}</td>
                <td className="px-2">{h.hostname ?? '—'}</td>
                <td className="px-2">{h.icmpType ?? '—'}</td>
                <td className="px-2">{h.icmpCode ?? '—'}</td>
                <td className="px-2 tabular-nums">{h.rtt?.toFixed(1) ?? '—'}</td>
                <td className="px-2"><StatusBadge status={h.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loading && <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted"><Loader2 size={16} className="animate-spin" /> Waiting for the next hop…</p>}
      {!loading && !rows.length && <p className="py-6 text-center text-sm text-muted">{hops.length ? 'No hops match your search.' : 'No hop data to show.'}</p>}
    </section>
  );
}
