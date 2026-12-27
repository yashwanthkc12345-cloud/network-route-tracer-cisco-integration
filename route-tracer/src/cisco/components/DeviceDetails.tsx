import { addressed, MODELS, peerOf, TYPE_LABEL } from '../model';
import type { Device, LinkStatus, Topology } from '../types';

export default function DeviceDetails({ topology, device, links }: { topology: Topology; device: Device; links: LinkStatus }) {
  const ports = [...new Set([...device.interfaces.map((i) => i.name), ...MODELS[device.model].ports.filter((p) => peerOf(topology, device, p)), ...(device.svis ?? []).map((s) => `Vlan${s.vlan}`)])];
  const routes = [
    ...addressed(device).map((a) => `Connected: ${a.name} ${a.ip} ${a.mask}`),
    ...(device.static_routes ?? []).map((r) => `Static: ${r.network} ${r.mask} via ${r.next_hop}`),
    ...(device.rip?.enabled ? ['RIP version 2 enabled'] : []),
    ...(device.ospf?.enabled ? [`OSPF process ${device.ospf.process_id ?? 1}, area ${device.ospf.area ?? 0}${device.ospf.router_id ? `, router-id ${device.ospf.router_id}` : ''}`] : []),
  ];
  return (
    <section className="card" aria-label="Device details">
      <h3 className="font-semibold">{device.name} <span className="text-sm font-normal text-muted">{TYPE_LABEL[device.type]} · {device.model}</span></h3>
      <p className="mb-2 text-sm text-muted">Default gateway: {device.gateway || '—'}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead><tr className="border-b border-line/30 text-xs text-muted">{['Interface', 'IP address', 'Subnet mask', 'Interface status', 'Connection'].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
          <tbody>
            {ports.map((p) => {
              const itf = device.interfaces.find((i) => i.name === p);
              const address = addressed(device).find((a) => a.name === p);
              const parent = p.split('.')[0];
              const peer = peerOf(topology, device, parent);
              const virtual = p.startsWith('Vlan');
              return (
                <tr key={p} className="border-b border-line/15">
                  <td className="px-2 py-1 font-mono text-xs">{p}</td>
                  <td className="px-2 font-mono text-xs">{address?.ip ?? '—'}</td>
                  <td className="px-2 font-mono text-xs">{address?.mask ?? '—'}</td>
                  <td className="px-2">{itf?.shutdown ? 'Shut down' : 'Enabled'}{itf?.mode ? ` (${itf.mode}${itf.mode === 'access' && itf.vlan ? ` VLAN ${itf.vlan}` : ''})` : ''}</td>
                  <td className="px-2">
                    {virtual ? 'Virtual interface' : !peer ? <span className="text-muted">Not cabled</span> : (
                      <span className={links[peer.link.id] === 'ok' ? 'text-emerald-500' : links[peer.link.id] === 'error' ? 'text-rose-500' : 'text-muted'}>
                        {peer.device.name} {peer.port} ({links[peer.link.id] === 'ok' ? 'check passed' : links[peer.link.id] === 'error' ? 'check failed' : 'not checked'})
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h4 className="mt-3 text-xs font-medium text-muted">Routing information (as configured, not learned)</h4>
      {routes.length ? <ul className="mt-1 space-y-1 font-mono text-xs">{routes.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="text-sm text-muted">None.</p>}
    </section>
  );
}
