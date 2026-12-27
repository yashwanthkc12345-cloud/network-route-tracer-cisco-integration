import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import { fetchSimulations } from '../cisco/api';
import CliGenerator from '../cisco/components/CliGenerator';
import Comparison from '../cisco/components/Comparison';
import Designer from '../cisco/components/Designer';
import DeviceConfig from '../cisco/components/DeviceConfig';
import Importer from '../cisco/components/Importer';
import Instructions from '../cisco/components/Instructions';
import SimHistory from '../cisco/components/SimHistory';
import { useTopology } from '../cisco/store';
import type { SimRecord } from '../cisco/types';
import Tracer from './Tracer';

const TABS = [
  ['designer', 'Network Topology Designer'], ['devices', 'Device Configuration'], ['cli', 'Cisco CLI Generator'], ['guide', 'Packet Tracer Instructions'],
  ['import', 'Simulation Result Importer'], ['history', 'Simulation History'], ['traceroute', 'Real Traceroute'], ['compare', 'Network Comparison'],
] as const;

export default function Cisco() {
  const store = useTopology();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'designer';
  const go = (id: string) => setParams({ tab: id });
  const [selected, setSelected] = useState<string | null>(null);
  const [shownId, setShownId] = useState('');
  const [records, setRecords] = useState<SimRecord[]>([]);
  const [error, setError] = useState('');
  const refresh = useCallback(() => fetchSimulations().then((r) => { setRecords(r); setError(''); }, (e: Error) => setError(e.message)), []);
  useEffect(() => { refresh(); }, [refresh]);

  return (
    <>
      <PageHeader title="Cisco Packet Tracer" subtitle="Design, generate IOS configurations, run them by hand in Packet Tracer, then import the results">
        <span role="status" className={`rounded-full border px-3 py-1 text-xs ${store.state === 'error' ? 'border-rose-500/50 text-rose-500' : 'border-line/40 text-muted'}`}>
          {{ loading: 'Loading…', saving: 'Saving…', saved: 'Design saved', error: 'Not saved' }[store.state]}
        </span>
      </PageHeader>
      {store.state === 'error' && <p role="alert" className="card flex flex-wrap items-center gap-3 !border-rose-500 text-sm">{store.error}<button className="btn" onClick={store.retry}>Retry save</button></p>}
      <div role="tablist" aria-label="Packet Tracer sections" className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={`btn !px-3 !py-1.5 ${tab === id ? 'btn-primary' : ''}`} onClick={() => go(id)}>{label}</button>)}
      </div>
      <div role="tabpanel" className="space-y-5">
        {tab === 'designer' && <Designer store={store} selected={selected} setSelected={setSelected} records={records} shownId={shownId} setShownId={setShownId} configure={() => go('devices')} />}
        {tab === 'devices' && <DeviceConfig store={store} selected={selected} setSelected={setSelected} />}
        {tab === 'cli' && <CliGenerator store={store} />}
        {tab === 'guide' && <Instructions topology={store.topology} />}
        {tab === 'import' && <Importer topology={store.topology} onImported={refresh} />}
        {tab === 'history' && <SimHistory records={records} error={error} refresh={refresh} topology={store.topology} showOnMap={(id) => { setShownId(id); go('designer'); }} />}
        {tab === 'traceroute' && <Tracer />}
        {tab === 'compare' && <Comparison records={records} />}
      </div>
    </>
  );
}
