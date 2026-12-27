import { Laptop, Router, Server, X } from 'lucide-react';
import { useState } from 'react';
import type { Hop, TraceResult } from '../types';
import { ms } from '../utils/stats';
import { CopyButton, StatusBadge } from './ui';

const PLANNED = ['Local Router', 'Intermediate Router 1', 'Intermediate Router 2', 'Intermediate Router 3', 'Destination Server'];
const pending = (hop: number, isDestination: boolean): Hop => ({ hop, ttl: hop, ip: null, hostname: null, icmpType: null, icmpCode: null, rtt: null, status: 'pending', isDestination });

/** Real hops first; while tracing (or before it) the expected path is shown as pending. */
function nodes(result: TraceResult | null): Hop[] {
  const hops = result?.hops ?? [];
  const waiting = !result || result.status === 'running';
  if (!waiting || hops.some((h) => h.isDestination)) return hops;
  const max = result?.maxHops ?? PLANNED.length;
  const total = Math.min(max, Math.max(PLANNED.length, hops.length + 1));
  return [...hops, ...Array.from({ length: total - hops.length }, (_, i) => {
    const n = hops.length + i + 1;
    return pending(n, n === total);
  })];
}

const name = (h: Hop) => (h.isDestination ? 'Destination Server' : h.hop === 1 ? 'Local Router' : `Intermediate Router ${h.hop - 1}`);
const STYLE = { success: 'border-emerald-500/60', unreachable: 'border-rose-500/70', timeout: 'border-rose-500/70 border-dashed', pending: 'border-line/40 border-dashed opacity-60' };

export default function Topology({ result }: { result: TraceResult | null }) {
  const [selected, setSelected] = useState<number | null>(null);
  const list = nodes(result);
  const node = list.find((h) => h.hop === selected);
  const box = 'flex w-full max-w-xs shrink-0 flex-col items-center rounded-2xl border-2 bg-panel/70 p-3 text-center xl:w-36';

  return (
    <section className="card">
      <h2 className="font-semibold">Network topology</h2>
      <p className="text-xs text-muted">Arrows of light show probe direction. Select a node for details.</p>
      <div className="flex flex-col items-center py-5 xl:flex-row xl:items-stretch xl:overflow-x-auto">
        <div className={`${box} border-blue-500/70`}>
          <Laptop className="text-blue-500" />
          <span className="mt-1 text-sm font-medium">Source Computer</span>
          <span className="text-xs text-muted">This device</span>
        </div>
        {list.map((h) => (
          <div key={h.hop} className="flex w-full flex-col items-center xl:w-auto xl:flex-row">
            <div className={`link xl:self-center ${h.status === 'pending' && result?.status !== 'running' ? 'idle' : ''}`} />
            <button onClick={() => setSelected(h.hop)} aria-pressed={selected === h.hop}
              className={`${box} self-center transition hover:-translate-y-0.5 xl:self-stretch ${STYLE[h.status]} ${h.isDestination ? '!border-purple-500 shadow-lg shadow-purple-500/30' : ''} ${selected === h.hop ? 'ring-2 ring-cyan-400' : ''}`}>
              {h.isDestination ? <Server className="text-purple-500" /> : <Router className={h.status === 'timeout' ? 'text-rose-500' : 'text-cyan-500'} />}
              <span className="mt-1 text-sm font-medium">{name(h)}</span>
              <span className="text-xs text-muted">Hop {h.hop}</span>
              <span className="w-full break-all text-xs">{h.ip ?? (h.status === 'timeout' ? 'No reply (*)' : 'Waiting')}</span>
              <span className="text-xs text-muted">{h.status === 'timeout' ? 'Timed out' : ms(h.rtt)}</span>
            </button>
          </div>
        ))}
      </div>
      {node && (
        <div className="fade-in rounded-xl border border-cyan-500/40 p-4">
          <div className="mb-3 flex items-center gap-3">
            <h3 className="font-semibold">{name(node)}</h3>
            <StatusBadge status={node.status} />
            <button className="icon-btn ml-auto" aria-label="Close details" onClick={() => setSelected(null)}><X size={16} /></button>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-4">
            {[['Hop / TTL', `${node.hop} / ${node.ttl}`], ['Hostname', node.hostname ?? '—'], ['ICMP type / code', `${node.icmpType ?? '—'} / ${node.icmpCode ?? '—'}`], ['RTT', ms(node.rtt)]].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="break-all">{v}</dd></div>
            ))}
            <div className="sm:col-span-4"><dt className="text-xs text-muted">IP address</dt><dd className="flex items-center gap-1 break-all">{node.ip ?? '—'}{node.ip && <CopyButton text={node.ip} />}</dd></div>
          </dl>
        </div>
      )}
    </section>
  );
}
