import { AlertTriangle, Loader2, Play, Square } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import HopTable from '../components/HopTable';
import ResultActions from '../components/ResultActions';
import { PageHeader, SourceBanner, StatusBadge } from '../components/ui';
import { useApp } from '../state/AppContext';
import type { DemoScenario, IpVersion } from '../types';
import { validateDestination } from '../utils/validate';

const STAGES = [['resolving', 'Resolving destination'], ['probing', 'Sending probes'], ['discovering', 'Discovering hops'], ['calculating', 'Calculating RTT'], ['done', 'Trace completed']] as const;

export default function Tracer() {
  const { mode, result, running, start, stop, stopping } = useApp();
  const [destination, setDestination] = useState(result?.destination ?? '');
  const [ipVersion, setIpVersion] = useState<IpVersion>(result?.ipVersion ?? 'ipv4');
  const [maxHops, setMaxHops] = useState(result?.maxHops ?? 30);
  const [timeout, setProbeTimeout] = useState(result?.timeout ?? 2);
  const [probesPerHop, setProbes] = useState(result?.probesPerHop ?? 3);
  const [scenario, setScenario] = useState<DemoScenario>('healthy');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = destination.trim();
    const problem = validateDestination(value, ipVersion);
    setError(problem);
    if (!problem) start({ destination: value, ipVersion, maxHops, timeout, probesPerHop }, scenario);
  };

  return (
    <>
      <PageHeader title="Route Tracer" subtitle="Follow the path to a destination, one TTL at a time"><ResultActions /></PageHeader>
      <form className="card space-y-4" onSubmit={submit} noValidate>
        <div>
          <label className="label" htmlFor="dest">Destination hostname or IP address</label>
          <input id="dest" className="input" placeholder="google.com" value={destination} disabled={running} aria-invalid={!!error} aria-describedby={error ? 'dest-error' : undefined}
            onChange={(e) => { setDestination(e.target.value); setError(null); }} />
          {error && <p id="dest-error" role="alert" className="mt-1 text-sm text-rose-500">{error}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">Examples:
            {['google.com', 'cloudflare.com', '8.8.8.8'].map((x) => (
              <button type="button" key={x} disabled={running} className="btn !px-3 !py-1 !text-xs" onClick={() => { setDestination(x); setError(null); if (x === '8.8.8.8') setIpVersion('ipv4'); }}>{x}</button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <fieldset disabled={running}>
            <legend className="label">IP version</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['ipv4', 'ipv6'] as const).map((v) => (
                <button type="button" key={v} aria-pressed={ipVersion === v} className={`btn ${ipVersion === v ? 'btn-primary' : ''}`} onClick={() => { setIpVersion(v); setError(null); }}>{v.replace('ip', 'IP')}</button>
              ))}
            </div>
          </fieldset>
          <label><span className="label" title="Highest TTL / Hop Limit to probe">Maximum hops</span>
            <select className="input" value={maxHops} disabled={running} onChange={(e) => setMaxHops(Number(e.target.value))}>
              {[...new Set([3, 5, 10, 15, 20, 30, 64, maxHops])].sort((a, b) => a - b).map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          {mode === 'live' && (
            <div className="grid grid-cols-2 gap-2">
              <label><span className="label" title="How long to wait for each reply">Probe timeout</span>
                <select className="input" value={timeout} disabled={running} onChange={(e) => setProbeTimeout(Number(e.target.value))}>
                  {[0.5, 1, 2, 3, 5].map((n) => <option key={n} value={n}>{n} s</option>)}
                </select>
              </label>
              <label><span className="label">Probes per hop</span>
                <select className="input" value={probesPerHop} disabled={running} onChange={(e) => setProbes(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
            </div>
          )}
          {mode === 'demo' && (
            <label><span className="label">Demo scenario</span>
              <select className="input" value={scenario} disabled={running} onChange={(e) => setScenario(e.target.value as DemoScenario)}>
                <option value="healthy">Healthy path</option>
                <option value="silent-hop">One silent hop</option>
                <option value="unreachable">Unreachable destination</option>
              </select>
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={running}><Play size={16} /> Start Trace</button>
          <button type="button" className="btn" disabled={!running || stopping} onClick={stop}><Square size={16} /> {stopping ? 'Stopping…' : 'Stop Trace'}</button>
        </div>
      </form>

      <SourceBanner source={result?.source ?? mode} />

      {result && (
        <section className="card" aria-live="polite">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {running && <Loader2 size={18} className="animate-spin text-cyan-500" />}
            <strong>{result.destination}</strong>
            <span className="break-all text-muted">{result.destinationIp}</span>
            <StatusBadge status={result.status} />
            <span className="ml-auto text-muted">{result.hops.length} hops probed (limit {result.maxHops})</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line/20" role="progressbar" aria-label="Trace progress">
            <div className={`h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-purple-500 transition-all duration-500 ${running ? 'animate-pulse' : ''}`}
              style={{ width: `${running ? Math.min(95, 5 + (result.source === 'live' ? (result.hops.length / result.maxHops) * 90 : result.hops.length * 16)) : result.status === 'completed' ? 100 : (result.hops.length / result.maxHops) * 100}%` }} />
          </div>
          <ol className="mt-3 flex flex-wrap gap-2 text-xs" aria-label="Trace stages">
            {STAGES.map(([key, label]) => {
              const active = key === 'done' ? result.status === 'completed' : running && result.stage === key;
              return <li key={key} aria-current={active ? 'step' : undefined} className={`rounded-full border px-3 py-1 ${active ? 'border-cyan-400 bg-cyan-500/15 text-ink' : 'border-line/30 text-muted'}`}>{label}</li>;
            })}
          </ol>
          {running && !!result.currentTtl && <p className="mt-2 text-xs text-muted">Current TTL: {result.currentTtl}</p>}
          {result.error && <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-rose-500"><AlertTriangle size={16} />{result.error}</p>}
          {!!result.hops.length && <p className="mt-3 text-sm"><Link className="text-cyan-500 underline" to="/topology">View topology</Link> · <Link className="text-cyan-500 underline" to="/latency">View latency graphs</Link></p>}
        </section>
      )}
      <HopTable hops={result?.hops ?? []} loading={running} />
    </>
  );
}
