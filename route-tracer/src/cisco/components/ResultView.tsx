import { StatusBadge } from '../../components/ui';
import { ms } from '../../utils/stats';
import type { SimRecord, Topology } from '../types';

export const deliveryText = (r: SimRecord['result']) => (r.packet_delivery ? `${r.packet_delivery.received} of ${r.packet_delivery.sent} packets received` : 'Not reported in imported data');

export default function ResultView({ record, topology }: { record: SimRecord; topology: Topology }) {
  const r = record.result;
  const configured = topology.devices.filter((d) => d.static_routes?.length || d.rip?.enabled || d.ospf?.enabled)
    .map((d) => `${d.name}: ${[d.static_routes?.length ? `${d.static_routes.length} static` : '', d.rip?.enabled ? 'RIP' : '', d.ospf?.enabled ? 'OSPF' : ''].filter(Boolean).join(', ')}`);
  return (
    <section className="card space-y-3" aria-label="Imported simulation result">
      <p className="rounded-xl border border-purple-500/50 bg-purple-500/10 px-4 py-2 text-sm">
        <strong>{r.is_example ? 'EXAMPLE DATA — not a simulation result.' : 'Imported Packet Tracer data.'}</strong> Source: <code>{r.source}</code>, file {record.filename}, imported {new Date(record.imported_at).toLocaleString()}. Supplied by the user; this application cannot verify it, and it is not a measurement of a real network.
      </p>
      {!!record.warnings.length && <ul className="rounded-xl border border-amber-500/50 px-4 py-2 text-sm text-amber-500">{record.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[['Path', `${r.source_device} → ${r.destination_device}${r.destination_ip ? ` (${r.destination_ip})` : ''}`], ['Simulation status', r.simulation_status], ['Packet delivery', deliveryText(r)], ['Packet Tracer mode', r.mode ?? 'Not reported']].map(([k, v]) => (
          <div key={k}><dt className="text-xs text-muted">{k}</dt><dd>{v}</dd></div>
        ))}
        <div><dt className="text-xs text-muted">Connectivity</dt><dd><StatusBadge status={r.connectivity === 'success' ? 'success' : 'failed'} /></dd></div>
      </dl>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead><tr className="border-b border-line/30 text-xs text-muted">{['Hop', 'Device', 'IP address', 'Interface', 'Simulated RTT', 'Status'].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
          <tbody>
            {r.hops.map((h, i) => (
              <tr key={i} className="border-b border-line/15">
                <td className="px-2 py-1">{i + 1}</td><td className="px-2">{h.device ?? '—'}</td><td className="px-2 font-mono text-xs">{h.ip_address ?? '*'}</td>
                <td className="px-2">{h.interface ?? '—'}</td><td className="px-2">{h.rtt_ms === null || h.rtt_ms === undefined ? 'Not available' : ms(h.rtt_ms)}</td>
                <td className="px-2"><StatusBadge status={h.status === 'timeout' ? 'timeout' : 'success'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!r.hops.length && <p className="py-2 text-sm text-muted">No hops in this result.</p>}
      </div>
      <div className="text-sm">
        <h3 className="text-xs font-medium text-muted">Routing information</h3>
        {r.routing?.length
          ? <ul className="font-mono text-xs">{r.routing.map((x, i) => <li key={i}>{x.device}: {x.protocol} {x.network}{x.next_hop ? ` via ${x.next_hop}` : ''}</li>)}</ul>
          : <p>Not included in the imported data.{configured.length ? ` Configured in your design (not observed): ${configured.join('; ')}.` : ''}</p>}
      </div>
      {r.notes && <p className="text-sm text-muted">Notes: {r.notes}</p>}
      {r.raw_output && <details className="text-sm"><summary className="cursor-pointer">Original command output</summary><pre className="mt-2 overflow-auto rounded-xl border border-line/25 p-3 text-xs">{r.raw_output}</pre></details>}
    </section>
  );
}
