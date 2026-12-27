import { isHost, TYPE_LABEL } from '../model';
import type { Device, Topology } from '../types';

/** Routers, PCs and servers need a crossover cable to each other; switches need one to other switches. */
const cable = (a: Device, b: Device) => (a.type.endsWith('switch') === b.type.endsWith('switch') ? 'Copper cross-over' : 'Copper straight-through');

export default function Instructions({ topology }: { topology: Topology }) {
  const byId = new Map(topology.devices.map((d) => [d.id, d]));
  const hosts = topology.devices.filter(isHost);
  const table = (head: string[], rows: string[][]) => (
    <div className="my-2 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm">
      <thead><tr className="border-b border-line/30 text-xs text-muted">{head.map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line/15">{r.map((c, n) => <td key={n} className="px-2 py-1">{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
  return (
    <section className="card space-y-4 text-sm leading-relaxed">
      <p className="rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2">These are manual steps. This application does not open, control or read Cisco Packet Tracer.</p>
      {!topology.devices.length && <p>Design a topology first; this page then lists your devices, cables and addresses.</p>}
      <div><h3 className="font-semibold">1. Place these devices</h3>{table(['Name', 'Type', 'Packet Tracer model'], topology.devices.map((d) => [d.name, TYPE_LABEL[d.type], d.model]))}</div>
      <div><h3 className="font-semibold">2. Cable them</h3>{table(['From', 'To', 'Cable'], topology.links.flatMap((l) => {
        const a = byId.get(l.a.device), b = byId.get(l.b.device);
        return a && b ? [[`${a.name} ${l.a.interface}`, `${b.name} ${l.b.interface}`, cable(a, b)]] : [];
      }))}</div>
      <div><h3 className="font-semibold">3. Set the PCs and servers (Desktop → IP Configuration → Static)</h3>{table(['Name', 'IPv4 address', 'Subnet mask', 'Default gateway'], hosts.map((d) => [d.name, d.interfaces[0]?.ip || '—', d.interfaces[0]?.mask || '—', d.gateway || '—']))}</div>
      <div><h3 className="font-semibold">4. Configure routers and switches</h3>
        <p>Download each file from the Cisco CLI Generator tab. In Packet Tracer click the device → CLI tab. On a new router answer <code>no</code> to the initial configuration dialog and press Enter. Copy the whole file, right-click in the CLI and choose Paste. Check the output for lines starting with <code>%</code>.</p></div>
      <div><h3 className="font-semibold">5. Verify</h3>
        <p>Routers: <code>show ip interface brief</code>, <code>show ip route</code>. Switches: <code>show vlan brief</code>, <code>show interfaces trunk</code>. Wait for link lights to turn green and for routing to converge (up to a minute).</p></div>
      <div><h3 className="font-semibold">6. Run the test</h3>
        <p>On the source PC open Desktop → Command Prompt and run <code>ping {hosts[1]?.interfaces[0]?.ip || '<destination IP>'}</code> then <code>tracert {hosts[1]?.interfaces[0]?.ip || '<destination IP>'}</code>. The first ping may time out while ARP resolves; repeat it. To watch packets, switch to Simulation mode (bottom right), send the ping and press Play or Capture/Forward.</p></div>
      <div><h3 className="font-semibold">7. Bring the result back</h3>
        <p>Copy the text of both commands and paste it into the Simulation Result Importer tab, which converts it to JSON for you to review and import. You can also write the JSON by hand (see SIMULATION_IMPORT_GUIDE.md).</p></div>
    </section>
  );
}
