import HopTable from '../components/HopTable';
import NoResult from '../components/NoResult';
import ResultActions from '../components/ResultActions';
import { PageHeader, SourceBanner } from '../components/ui';
import { useApp } from '../state/AppContext';

export default function Hops() {
  const { result, running } = useApp();
  return (
    <>
      <PageHeader title="Hop Details" subtitle={result ? `Replies on the path to ${result.destination}` : 'Per-hop probe replies'}><ResultActions /></PageHeader>
      {result ? <><SourceBanner source={result.source} /><HopTable hops={result.hops} loading={running} /></> : <NoResult />}
    </>
  );
}
