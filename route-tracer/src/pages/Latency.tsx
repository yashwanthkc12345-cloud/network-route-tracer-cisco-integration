import { ArrowDownToLine, ArrowUpToLine, Gauge } from 'lucide-react';
import LatencyCharts from '../components/LatencyCharts';
import NoResult from '../components/NoResult';
import ResultActions from '../components/ResultActions';
import { PageHeader, SourceBanner, StatCard } from '../components/ui';
import { useApp } from '../state/AppContext';
import { latencyStats, ms } from '../utils/stats';

export default function Latency() {
  const { result } = useApp();
  const s = latencyStats(result?.hops ?? []);
  return (
    <>
      <PageHeader title="Latency" subtitle="Round Trip Time across the route"><ResultActions /></PageHeader>
      {result ? (
        <>
          <SourceBanner source={result.source} />
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Minimum RTT" value={ms(s.min)} icon={ArrowDownToLine} />
            <StatCard label="Average RTT" value={ms(s.avg)} icon={Gauge} />
            <StatCard label="Maximum RTT" value={ms(s.max)} icon={ArrowUpToLine} />
          </div>
          <LatencyCharts result={result} />
        </>
      ) : <NoResult />}
    </>
  );
}
