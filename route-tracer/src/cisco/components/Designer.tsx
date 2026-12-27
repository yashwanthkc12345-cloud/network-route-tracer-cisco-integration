import { AlertTriangle, Plus, Trash2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { freePorts, MODELS, newDevice, TYPE_LABEL, uid } from '../model';
import { drawnPath } from '../path';
import type { TopologyStore } from '../store';
import template from '../template.json';
import type { DeviceType, SimRecord, Topology } from '../types';
import Canvas, { ICONS } from './Canvas';
import DeviceDetails from './DeviceDetails';

interface Props { store: TopologyStore; selected: string | null; setSelected: (id: string | null) => void; records: SimRecord[]; shownId: string; setShownId: (id: string) => void; configure: () => void }

export default function Designer({ store, selected, setSelected, records, shownId, setShownId, configure }: Props) {
  const { topology, update, issues, links, state } = store;
  const [ends, setEnds] = useState({ a: '', ap: '', b: '', bp: '' });
  const [confirm, setConfirm] = useState<'example' | 'clear' | null>(null);
  const device = topology.devices.find((d) => d.id === selected);
  const record = records.find((r) => r.id === shownId);
  const path = record ? drawnPath(topology, record.result) : null;
  useEffect(() => { if (shownId && !record && records.length) setShownId(''); }, [shownId, record, records, setShownId]);

  const replace = (kind: 'example' | 'clear', next: Topology) => {
    if (topology.devices.length && confirm !== kind) return setConfirm(kind);
    update(next); setSelected(null); setConfirm(null); setShownId('');
  };
  const remove = (id: string) => {
    update({ ...topology, devices: topology.devices.filter((d) => d.id !== id), links: topology.links.filter((l) => l.a.device !== id && l.b.device !== id) });
    setSelected(null);
  };
  const ports = (id: string) => { const d = topology.devices.find((x) => x.id === id); return d ? freePorts(topology, d) : []; };
  const connect = () => {
    update({ ...topology, links: [...topology.links, { id: uid('l'), a: { device: ends.a, interface: ends.ap }, b: { device: ends.b, interface: ends.bp } }] });
    setEnds({ a: '', ap: '', b: '', bp: '' });
  };
  const ready = ends.ap && ends.bp && ends.a !== ends.b && ports(ends.a).includes(ends.ap) && ports(ends.b).includes(ends.bp);

  const end = (label: string, id: 'a' | 'b', port: 'ap' | 'bp') => (
    <>
      <label className="min-w-0 flex-1"><span className="label">{label} device</span>
        <select className="input" value={ends[id]} onChange={(e) => setEnds({ ...ends, [id]: e.target.value, [port]: ports(e.target.value)[0] ?? '' })}>
          <option value="">Select…</option>
          {topology.devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="min-w-0 flex-1"><span className="label">{label} port</span>
        <select className="input" value={ends[port]} onChange={(e) => setEnds({ ...ends, [port]: e.target.value })}>
          {ports(ends[id]).map((p) => <option key={p}>{p}</option>)}
        </select>
      </label>
    </>
  );

  return (
    <>
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(TYPE_LABEL) as DeviceType[]).map((type) => {
            const Icon = ICONS[type];
            return <button key={type} className="btn !px-3" disabled={state === 'loading'} onClick={() => { const d = newDevice(type, topology); update({ ...topology, devices: [...topology.devices, d] }); setSelected(d.id); }}><Plus size={14} /><Icon size={16} /> {TYPE_LABEL[type]}</button>;
          })}
          <span className="ml-auto flex flex-wrap gap-2" onMouseLeave={() => setConfirm(null)}>
            <button className="btn" disabled={state === 'loading'} onClick={() => replace('example', structuredClone(template) as Topology)}>{confirm === 'example' ? 'Click again to replace' : 'Load example'}</button>
            <button className="btn" disabled={!topology.devices.length} onClick={() => replace('clear', { name: 'My topology', devices: [], links: [] })}><Trash2 size={16} /> {confirm === 'clear' ? 'Click again to clear' : 'Clear'}</button>
          </span>
        </div>
        <label className="block max-w-sm"><span className="label">Topology name</span>
          <input className="input" maxLength={80} value={topology.name} onChange={(e) => update({ ...topology, name: e.target.value || 'My topology' })} />
        </label>
        {records.length > 0 && (
          <label className="block max-w-xl"><span className="label">Overlay an imported Packet Tracer result</span>
            <select className="input" value={shownId} onChange={(e) => setShownId(e.target.value)}>
              <option value="">None (show configuration checks)</option>
              {records.map((r) => <option key={r.id} value={r.id}>{r.result.source_device} → {r.result.destination_device} · {r.result.connectivity} · {new Date(r.imported_at).toLocaleString()}{r.result.is_example ? ' · EXAMPLE' : ''}</option>)}
            </select>
          </label>
        )}
        {!topology.devices.length && <p className="text-sm text-muted">Add devices above, or load the example (PC1 → Switch1 → Router1 → Router2 → Router3 → Switch2 → Server1).</p>}
        <Canvas topology={topology} links={links} selected={selected} onSelect={setSelected}
          onMove={(id, x, y) => update({ ...topology, devices: topology.devices.map((d) => (d.id === id ? { ...d, x, y } : d)) })}
          result={record && path ? { path, success: record.result.connectivity === 'success' } : undefined} />
        <p className="text-xs text-muted">
          {record ? <>Showing <strong>imported</strong> result{record.result.is_example ? ' (EXAMPLE DATA)' : ''}: connectivity {record.result.connectivity}. Green = successful path, red = failed (links up to the hops that replied). Switches between hops are inferred from your cabling.{!path?.complete && ' Part of the path cannot be placed on this topology, so no packet is animated.'}</>
            : 'Green link = passes the configuration check. Red dashed = fails it. This is a check of your settings, not a simulation. Drag devices to arrange them.'}
        </p>
      </section>

      {!!issues.length && (
        <section className="card space-y-1" aria-label="Configuration issues">
          {issues.map((i, n) => (
            <button key={n} className="flex w-full items-start gap-2 text-left text-sm" onClick={() => i.device && setSelected(i.device)}>
              {i.severity === 'error' ? <XCircle size={16} className="mt-0.5 shrink-0 text-rose-500" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" />}
              {i.message}
            </button>
          ))}
        </section>
      )}

      <section className="card">
        <h2 className="mb-2 font-semibold">Connect devices (Ethernet)</h2>
        <div className="flex flex-wrap items-end gap-2">
          {end('From', 'a', 'ap')}{end('To', 'b', 'bp')}
          <button className="btn btn-primary" disabled={!ready} onClick={connect}>Connect</button>
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {topology.links.map((l) => {
            const name = (id: string) => topology.devices.find((d) => d.id === id)?.name ?? '?';
            const text = `${name(l.a.device)} ${l.a.interface} — ${name(l.b.device)} ${l.b.interface}`;
            return <li key={l.id} className="flex items-center gap-2 border-t border-line/15 pt-1"><span className="break-all">{text}</span>
              <button className="icon-btn ml-auto" aria-label={`Remove link ${text}`} title="Remove link" onClick={() => update({ ...topology, links: topology.links.filter((x) => x.id !== l.id) })}><Trash2 size={14} /></button></li>;
          })}
        </ul>
      </section>

      {device && MODELS[device.model] && (
        <>
          <DeviceDetails topology={topology} device={device} links={links} />
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={configure}>Configure {device.name}</button>
            <button className="btn" onClick={() => remove(device.id)}><Trash2 size={16} /> Delete device</button>
          </div>
        </>
      )}
    </>
  );
}
