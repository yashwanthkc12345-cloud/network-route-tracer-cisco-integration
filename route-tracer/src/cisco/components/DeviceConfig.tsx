import { Plus, Trash2 } from 'lucide-react';
import { ChangeEvent, useState } from 'react';
import { isHost, isSwitch, MODELS, peerOf, setInterface, TYPE_LABEL } from '../model';
import type { TopologyStore } from '../store';
import type { Device, Interface, PortMode } from '../types';

function Field({ label, value, onChange, placeholder, max }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; max?: number }) {
  return <label className="min-w-0"><span className="label">{label}</span><input className="input" value={value} placeholder={placeholder} maxLength={max ?? 15} onChange={(e) => onChange(e.target.value)} /></label>;
}
const int = (e: ChangeEvent<HTMLInputElement>) => Math.trunc(Number(e.target.value)) || 0;
const vlanList = (text: string) => text.split(',').map((v) => parseInt(v, 10)).filter((v) => v > 0 && v < 4095);

/** Keeps what the user typed ("10,") while storing only the parsed numbers. */
function VlanListField({ label, value, onChange }: { label: string; value: number[]; onChange: (v: number[]) => void }) {
  const [text, setText] = useState(value.join(','));
  return <Field label={label} value={text} max={100} placeholder="all" onChange={(t) => { setText(t); onChange(vlanList(t)); }} />;
}

export default function DeviceConfig({ store, selected, setSelected }: { store: TopologyStore; selected: string | null; setSelected: (id: string) => void }) {
  const { topology, update, issues } = store;
  const device = topology.devices.find((d) => d.id === selected) ?? topology.devices[0];
  const [extra, setExtra] = useState<string[]>([]);
  const [sub, setSub] = useState({ port: '', vlan: '' });
  if (!device) return <p className="card text-sm">Add devices in the Topology Designer first.</p>;

  const change = (next: Device) => update({ ...topology, devices: topology.devices.map((d) => (d.id === next.id ? next : d)) });
  const patch = (p: Partial<Device>) => change({ ...device, ...p });
  const ports = MODELS[device.model].ports;
  const shown = [...new Set([
    ...ports.filter((p) => !isSwitch(device) || peerOf(topology, device, p) || device.interfaces.some((i) => i.name === p) || extra.includes(`${device.id}/${p}`)),
    ...device.interfaces.map((i) => i.name),
  ])];
  const hidden = ports.filter((p) => !shown.includes(p));
  const routing = device.type === 'router' || device.type === 'l3switch';
  const mine = issues.filter((i) => i.device === device.id);
  const routes = device.static_routes ?? [], vlans = device.vlans ?? [], svis = device.svis ?? [];
  const ospf = { process_id: 1, router_id: '', area: 0, ...(device.ospf ?? { enabled: false }) };

  const portRow = (name: string) => {
    const itf: Interface = device.interfaces.find((i) => i.name === name) ?? { name };
    const set = (p: Partial<Interface>) => change(setInterface(device, name, p));
    const peer = peerOf(topology, device, name);
    const mode = itf.mode ?? 'access';
    const l3 = !isSwitch(device) || mode === 'routed';
    return (
      <fieldset key={`${device.id}/${name}`} className="rounded-xl border border-line/25 p-3">
        <legend className="px-1 font-mono text-xs">{name}{peer ? ` → ${peer.device.name}` : ''}</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {isSwitch(device) && (
            <label><span className="label">Port mode</span>
              <select className="input" value={mode} onChange={(e) => set({ mode: e.target.value as PortMode, ip: '', mask: '', vlan: null, allowed_vlans: [] })}>
                <option value="access">Access</option><option value="trunk">Trunk (802.1Q)</option>
                {device.type === 'l3switch' && <option value="routed">Routed</option>}
              </select>
            </label>
          )}
          {isSwitch(device) && mode === 'access' && (
            <label><span className="label">Access VLAN</span>
              <select className="input" value={itf.vlan ?? ''} onChange={(e) => set({ mode: 'access', vlan: e.target.value ? Number(e.target.value) : null })}>
                <option value="">1 (default)</option>
                {vlans.map((v) => <option key={v.id} value={v.id}>{v.id} {v.name}</option>)}
              </select>
            </label>
          )}
          {isSwitch(device) && mode === 'trunk' && <VlanListField label="Allowed VLANs (e.g. 10,20)" value={itf.allowed_vlans ?? []} onChange={(v) => set({ allowed_vlans: v })} />}
          {l3 && <Field label="IP address" value={itf.ip ?? ''} onChange={(ip) => set({ ip: ip.trim() })} />}
          {l3 && <Field label="Subnet mask" value={itf.mask ?? ''} placeholder="255.255.255.0" onChange={(mask) => set({ mask: mask.trim() })} />}
          {!isHost(device) && <Field label="Description" max={80} value={itf.description ?? ''} onChange={(description) => set({ description })} />}
          {!isHost(device) && <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={!!itf.shutdown} onChange={(e) => set({ shutdown: e.target.checked })} /> Shut down</label>}
          {name.includes('.') && <button className="btn self-end" onClick={() => patch({ interfaces: device.interfaces.filter((i) => i.name !== name) })}><Trash2 size={14} /> Remove</button>}
        </div>
      </fieldset>
    );
  };

  return (
    <>
      <section className="card flex flex-wrap items-end gap-3">
        <label className="min-w-40"><span className="label">Device</span>
          <select aria-label="Device" className="input" value={device.id} onChange={(e) => setSelected(e.target.value)}>
            {topology.devices.map((d) => <option key={d.id} value={d.id}>{d.name} ({TYPE_LABEL[d.type]})</option>)}
          </select>
        </label>
        <Field label="Hostname" max={63} value={device.name} onChange={(name) => patch({ name })} />
        <label><span className="label">Model</span>
          <select className="input" value={device.model} onChange={(e) => patch({ model: e.target.value })}>
            {Object.keys(MODELS).filter((m) => MODELS[m].type === device.type).map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        {device.type !== 'router' && <Field label="Default gateway" value={device.gateway ?? ''} onChange={(g) => patch({ gateway: g.trim() })} />}
      </section>

      {!!mine.length && <ul className="card space-y-1 text-sm">{mine.map((i, n) => <li key={n} className={i.severity === 'error' ? 'text-rose-500' : 'text-amber-500'}>{i.message}</li>)}</ul>}

      {isSwitch(device) && (
        <section className="card space-y-3">
          <h2 className="font-semibold">VLANs</h2>
          {vlans.map((v, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <label><span className="label">VLAN ID</span><input className="input" type="number" min={2} max={1001} value={v.id} onChange={(e) => patch({ vlans: vlans.map((x, n) => (n === i ? { ...x, id: int(e) } : x)) })} /></label>
              <Field label="Name" max={32} value={v.name ?? ''} onChange={(name) => patch({ vlans: vlans.map((x, n) => (n === i ? { ...x, name } : x)) })} />
              <button className="btn" onClick={() => patch({ vlans: vlans.filter((_, n) => n !== i) })}><Trash2 size={14} /> Remove</button>
            </div>
          ))}
          <button className="btn" onClick={() => patch({ vlans: [...vlans, { id: Math.max(9, ...vlans.map((v) => v.id)) + 1, name: '' }] })}><Plus size={14} /> Add VLAN</button>
          <h3 className="pt-2 text-sm font-semibold">VLAN interfaces ({device.type === 'l3switch' ? 'management and inter-VLAN routing' : 'management IP'})</h3>
          {svis.map((s, i) => {
            const set = (p: Partial<typeof s>) => patch({ svis: svis.map((x, n) => (n === i ? { ...x, ...p } : x)) });
            return (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <label><span className="label">VLAN</span><select className="input" value={s.vlan} onChange={(e) => set({ vlan: Number(e.target.value) })}>{[...new Set([1, ...vlans.map((v) => v.id), s.vlan])].map((v) => <option key={v}>{v}</option>)}</select></label>
                <Field label="IP address" value={s.ip} onChange={(ip) => set({ ip: ip.trim() })} />
                <Field label="Subnet mask" value={s.mask} onChange={(mask) => set({ mask: mask.trim() })} />
                <button className="btn" onClick={() => patch({ svis: svis.filter((_, n) => n !== i) })}><Trash2 size={14} /> Remove</button>
              </div>
            );
          })}
          <button className="btn" disabled={device.type === 'l2switch' && svis.length > 0} onClick={() => patch({ svis: [...svis, { vlan: [1, ...vlans.map((v) => v.id)].find((v) => !svis.some((s) => s.vlan === v)) ?? 1, ip: '', mask: '255.255.255.0' }] })}><Plus size={14} /> Add VLAN interface</button>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">Interfaces</h2>
        {shown.map(portRow)}
        {!!hidden.length && (
          <label className="block max-w-xs"><span className="label">Configure another port</span>
            <select className="input" value="" onChange={(e) => e.target.value && setExtra([...extra, `${device.id}/${e.target.value}`])}>
              <option value="">Select…</option>{hidden.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        )}
        {device.type === 'router' && (
          <div className="flex flex-wrap items-end gap-2">
            <label><span className="label">Subinterface on</span><select className="input" value={sub.port || ports[0]} onChange={(e) => setSub({ ...sub, port: e.target.value })}>{ports.map((p) => <option key={p}>{p}</option>)}</select></label>
            <Field label="VLAN (dot1Q)" value={sub.vlan} onChange={(vlan) => setSub({ ...sub, vlan: vlan.replace(/\D/g, '').slice(0, 4) })} />
            <button className="btn" disabled={!sub.vlan || device.interfaces.some((i) => i.name === `${sub.port || ports[0]}.${Number(sub.vlan)}`)}
              onClick={() => { patch({ interfaces: [...device.interfaces, { name: `${sub.port || ports[0]}.${Number(sub.vlan)}`, vlan: Number(sub.vlan) }] }); setSub({ ...sub, vlan: '' }); }}><Plus size={14} /> Add subinterface</button>
          </div>
        )}
      </section>

      {routing && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Static routes</h2>
          {routes.map((r, i) => {
            const set = (p: Partial<typeof r>) => patch({ static_routes: routes.map((x, n) => (n === i ? { ...x, ...p } : x)) });
            return (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <Field label="Destination network" value={r.network} onChange={(network) => set({ network: network.trim() })} />
                <Field label="Mask" value={r.mask} onChange={(mask) => set({ mask: mask.trim() })} />
                <Field label="Next hop" value={r.next_hop} onChange={(h) => set({ next_hop: h.trim() })} />
                <button className="btn" onClick={() => patch({ static_routes: routes.filter((_, n) => n !== i) })}><Trash2 size={14} /> Remove</button>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => patch({ static_routes: [...routes, { network: '', mask: '255.255.255.0', next_hop: '' }] })}><Plus size={14} /> Add static route</button>
            <button className="btn" disabled={routes.some((r) => r.network === '0.0.0.0' && r.mask === '0.0.0.0')} onClick={() => patch({ static_routes: [...routes, { network: '0.0.0.0', mask: '0.0.0.0', next_hop: '' }] })}><Plus size={14} /> Add default route</button>
          </div>
          <h2 className="pt-2 font-semibold">Dynamic routing</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!device.rip?.enabled} onChange={(e) => patch({ rip: { enabled: e.target.checked } })} /> RIP version 2 (all connected networks)</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ospf.enabled} onChange={(e) => patch({ ospf: { ...ospf, enabled: e.target.checked } })} /> OSPF (all connected networks)</label>
          {ospf.enabled && (
            <div className="grid gap-2 sm:grid-cols-3">
              <label><span className="label">Process ID</span><input className="input" type="number" min={1} max={65535} value={ospf.process_id} onChange={(e) => patch({ ospf: { ...ospf, process_id: int(e) } })} /></label>
              <label><span className="label">Area</span><input className="input" type="number" min={0} value={ospf.area} onChange={(e) => patch({ ospf: { ...ospf, area: int(e) } })} /></label>
              <Field label="Router ID (optional)" value={ospf.router_id} onChange={(v) => patch({ ospf: { ...ospf, router_id: v.trim() } })} />
            </div>
          )}
        </section>
      )}
    </>
  );
}
