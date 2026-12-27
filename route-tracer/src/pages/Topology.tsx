import ResultActions from '../components/ResultActions';
import TopologyView from '../components/Topology';
import { PageHeader, SourceBanner } from '../components/ui';
import { useApp } from '../state/AppContext';

export default function Topology() {
  const { result } = useApp();
  return (
    <>
      <PageHeader title="Topology" subtitle={result ? `Path to ${result.destination}` : 'Expected path. Run a trace to fill it in.'}><ResultActions /></PageHeader>
      {result && <SourceBanner source={result.source} />}
      <TopologyView result={result} />
    </>
  );
}
