import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TraceResult } from '../types';
import { latencyStats, ms } from '../utils/stats';

const axis = { tick: { fill: 'rgb(var(--muted))', fontSize: 12 }, stroke: 'rgb(var(--line) / 0.4)' };
const tooltip = {
  contentStyle: { background: 'rgb(var(--panel))', border: '1px solid rgb(var(--line) / 0.4)', borderRadius: 12 },
  labelFormatter: (hop: number) => `Hop ${hop}`,
  formatter: (v: number) => [`${v} ms`, 'RTT'] as [string, string],
  cursor: { fill: 'rgb(var(--line) / 0.12)', stroke: 'rgb(var(--line))' },
};

export default function LatencyCharts({ result, only }: { result: TraceResult; only?: 'line' }) {
  const data = result.hops.map((h) => ({ hop: h.hop, rtt: h.rtt }));
  const { min, max, avg } = latencyStats(result.hops);
  const suffix = result.source === 'demo' ? ' (illustrative)' : '';
  const xAxis = <XAxis dataKey="hop" {...axis} height={45} label={{ value: 'Hop Number', position: 'insideBottom', fill: 'rgb(var(--muted))', fontSize: 12 }} />;
  const yAxis = <YAxis {...axis} width={60} label={{ value: 'Latency (ms)', angle: -90, position: 'insideLeft', fill: 'rgb(var(--muted))', fontSize: 12 }} />;
  const grid = <CartesianGrid stroke="rgb(var(--line) / 0.18)" vertical={false} />;

  if (min === null) return <div className="card text-center text-sm text-muted">No RTT values to plot yet.</div>;
  return (
    <div className={`grid gap-5 ${only ? '' : 'xl:grid-cols-2'}`}>
      <section className="card min-w-0">
        <h2 className="mb-1 font-semibold">RTT per hop{suffix}</h2>
        <p className="mb-3 text-xs text-muted">Average {ms(avg)} (dashed). Timed-out hops leave a gap.</p>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={data} margin={{ top: 8, right: 8 }}>
            {grid}{xAxis}{yAxis}<Tooltip {...tooltip} />
            <ReferenceLine y={avg!} stroke="#a855f7" strokeDasharray="6 4" />
            <Line type="monotone" dataKey="rtt" stroke="#06b6d4" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls={false} animationDuration={800} />
          </LineChart>
        </ResponsiveContainer>
      </section>
      {!only && (
        <section className="card min-w-0">
          <h2 className="mb-1 font-semibold">Latency comparison{suffix}</h2>
          <p className="mb-3 text-xs text-muted">Green: minimum ({ms(min)}). Red: maximum ({ms(max)}).</p>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} margin={{ top: 8, right: 8 }}>
              {grid}{xAxis}{yAxis}<Tooltip {...tooltip} />
              <Bar dataKey="rtt" radius={[6, 6, 0, 0]}>
                {data.map((d) => <Cell key={d.hop} fill={d.rtt === min ? '#10b981' : d.rtt === max ? '#f43f5e' : '#3b82f6'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}
    </div>
  );
}
