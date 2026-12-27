import { Download, Upload } from 'lucide-react';
import { FormEvent, useState } from 'react';
import example from '../../../samples/example-simulation-result.json';
import { useApp } from '../../state/AppContext';
import { importSimulation, parseOutput, saveFile } from '../api';
import { isHost } from '../model';
import type { SimRecord, Topology } from '../types';
import ResultView from './ResultView';

export default function Importer({ topology, onImported }: { topology: Topology; onImported: (r: SimRecord) => void }) {
  const { notify } = useApp();
  const hosts = topology.devices.filter(isHost);
  const [last, setLast] = useState<SimRecord | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ source_device: '', destination_device: '', tracert_output: '', ping_output: '', mode: '' });
  const [draft, setDraft] = useState('');
  const source = form.source_device || hosts[0]?.name || '';
  const destination = form.destination_device || hosts[1]?.name || '';

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const store = (body: Blob | string, name: string) => run(async () => {
    setLast(null);
    const record = await importSimulation(body, name);
    setLast(record); setDraft(''); onImported(record);
    notify('Simulation result imported.', 'success');
  });
  const convert = (e: FormEvent) => {
    e.preventDefault();
    run(async () => setDraft(JSON.stringify(await parseOutput({ ...form, source_device: source, destination_device: destination, mode: form.mode || null }), null, 2)));
  };
  const field = (k: keyof typeof form) => ({ value: form[k], onChange: (e: { target: { value: string } }) => { setForm({ ...form, [k]: e.target.value }); setDraft(''); setError(''); } });

  return (
    <>
      <section className="card space-y-3">
        <h2 className="font-semibold">Upload a JSON file</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className={`btn btn-primary cursor-pointer ${busy ? 'pointer-events-none opacity-40' : ''}`}><Upload size={16} /> Choose .json file
            <input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > 256 * 1024) return setError('The file is larger than 256 KB.');
              store(file, file.name);
            }} />
          </label>
          <button className="btn" onClick={() => saveFile('example-simulation-result.json', JSON.stringify(example, null, 2), 'application/json')}><Download size={16} /> Example schema file</button>
          <span className="text-xs text-muted">The example shows the format only. It is not a simulation result.</span>
        </div>
      </section>

      <form className="card space-y-3" onSubmit={convert}>
        <h2 className="font-semibold">Or paste output from the Packet Tracer PC Command Prompt</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {([['source_device', 'Source device', source], ['destination_device', 'Destination device', destination]] as const).map(([key, label, value]) => (
            <label key={key}><span className="label">{label}</span>
              {hosts.length
                ? <select aria-label={label} className="input" {...field(key)} value={value}>{!value && <option value="">Select…</option>}{hosts.map((h) => <option key={h.id}>{h.name}</option>)}</select>
                : <input aria-label={label} className="input" maxLength={63} {...field(key)} />}
            </label>
          ))}
          <label><span className="label">Packet Tracer mode</span><select className="input" {...field('mode')}><option value="">Not stated</option><option value="realtime">Realtime</option><option value="simulation">Simulation</option></select></label>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <label><span className="label">tracert output</span><textarea className="input h-40 font-mono text-xs" maxLength={15000} placeholder="Tracing route to …" {...field('tracert_output')} /></label>
          <label><span className="label">ping output</span><textarea className="input h-40 font-mono text-xs" maxLength={4000} placeholder="Pinging …" {...field('ping_output')} /></label>
        </div>
        <button className="btn" disabled={busy || !source || !destination || !(form.tracert_output.trim() || form.ping_output.trim())}>Convert to JSON</button>
        {draft && (
          <>
            <label className="block"><span className="label">Review before importing</span><textarea className="input h-72 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => store(draft, 'pasted-output.json')}>Import this result</button>
          </>
        )}
      </form>

      {error && <p role="alert" className="card !border-rose-500 text-sm">{error.split(' | ').map((line) => <span key={line} className="block">{line}</span>)}</p>}
      {last && <ResultView record={last} topology={topology} />}
    </>
  );
}
