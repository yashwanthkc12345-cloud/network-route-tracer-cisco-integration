import { Copy, Download, FileCode2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { generateConfigs, saveFile } from '../api';
import type { TopologyStore } from '../store';
import type { ConfigFile } from '../types';

export default function CliGenerator({ store }: { store: TopologyStore }) {
  const { topology, issues, state } = store;
  const { copy, notify } = useApp();
  const [files, setFiles] = useState<ConfigFile[]>([]);
  const [shown, setShown] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setFiles([]); setError(''); }, [topology]); // never offer files older than the design

  const errors = issues.filter((i) => i.severity === 'error');
  const file = files.find((f) => f.device_id === shown) ?? files[0];
  const generate = async () => {
    setBusy(true); setError('');
    try { setFiles(await generateConfigs(topology)); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy || state === 'loading' || !topology.devices.length} onClick={generate}><FileCode2 size={16} /> {busy ? 'Generating…' : 'Generate configurations'}</button>
        <span className="text-sm text-muted">One .cfg file per router and switch. PCs and servers are set in their IP Configuration screen.</span>
      </div>
      {state === 'saved' && !!errors.length && <p className="text-sm text-rose-500">{errors.length} error(s) must be fixed before files can be generated. See the Topology Designer.</p>}
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      {file && (
        <>
          <div className="flex flex-wrap gap-2">
            {files.map((f) => (
              <span key={f.device_id} className="inline-flex gap-1">
                <button className={`btn !px-3 ${f === file ? 'btn-primary' : ''}`} onClick={() => setShown(f.device_id)}>{f.filename}</button>
                <button className="btn !px-2" aria-label={`Download ${f.filename}`} title={`Download ${f.filename}`} onClick={() => { saveFile(f.filename, f.content); notify(`Downloaded ${f.filename}`, 'success'); }}><Download size={14} /></button>
              </span>
            ))}
          </div>
          <button className="btn" onClick={() => copy(file.content)}><Copy size={14} /> Copy {file.filename}</button>
          <pre className="max-h-[32rem] overflow-auto rounded-xl border border-line/25 bg-base/70 p-3 text-xs" aria-label={file.filename}>{file.content}</pre>
        </>
      )}
    </section>
  );
}
