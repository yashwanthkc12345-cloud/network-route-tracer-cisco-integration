import { ArrowDownToLine, ArrowUpToLine, Gauge, Route, Server } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import LatencyCharts from '../components/LatencyCharts';
import NoResult from '../components/NoResult';
import { PageHeader, SourceBanner, StatCard, StatusBadge } from '../components/ui';
import { useApp } from '../state/AppContext';
import { latencyStats, ms } from '../utils/stats';

export default function Dashboard() {
  const { result, records, open } = useApp();
  const navigate = useNavigate();
  const shown = result ?? records[0] ?? null;
  const stats = latencyStats(shown?.hops ?? []);
  const destination = !shown ? '—' : shown.hops.some((h) => h.isDestination) ? 'Reached' : shown.status === 'running' ? 'Tracing…' : 'Not reached';

  return (
    <>
      <PageHeader title="Dashboard" subtitle={shown ? `Latest trace: ${shown.destination}` : 'Network path and latency overview'}>
        <Link to="/tracer" className="btn btn-primary">New trace</Link>
      </PageHeader>
      {shown && <SourceBanner source={shown.source} />}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total hops" icon={Route} value={shown ? String(shown.hops.length) : '—'} hint="Hops probed, including silent ones" />
        <StatCard label="Average latency" icon={Gauge} value={ms(stats.avg)} hint="Mean RTT of responding hops" />
        <StatCard label="Minimum latency" icon={ArrowDownToLine} value={ms(stats.min)} />
        <StatCard label="Maximum latency" icon={ArrowUpToLine} value={ms(stats.max)} />
        <StatCard label="Destination status" icon={Server} value={destination} />
      </div>
      {shown ? <LatencyCharts result={shown} only="line" /> : <NoResult />}
      <section className="card">
        <h2 className="mb-2 font-semibold">Recent traceroute activity</h2>
        {!records.length && <p className="text-sm text-muted">No traces saved yet.</p>}
        {records.slice(0, 5).map((r) => (
          <button key={r.id} className="flex w-full flex-wrap items-center gap-3 border-t border-line/20 py-3 text-left text-sm hover:bg-line/10" onClick={() => { open(r); navigate('/hops'); }}>
            <strong>{r.destination}</strong>
            {r.source === 'demo' && <span className="text-xs text-amber-500">Demo</span>}
            <span className="text-muted">{r.hops.length} hops · {ms(latencyStats(r.hops).avg)}</span>
            <span className="ml-auto text-xs text-muted">{new Date(r.startedAt).toLocaleString()}</span>
            <StatusBadge status={r.status} />
          </button>
        ))}
      </section>
    </>
  );
}
