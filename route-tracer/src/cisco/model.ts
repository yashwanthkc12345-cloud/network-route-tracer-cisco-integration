import type { Device, DeviceType, Interface, Link, Topology } from './types';

const range = (prefix: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
const SWITCH_PORTS = [...range('FastEthernet0/', 1, 24), ...range('GigabitEthernet0/', 1, 2)];

/** Keep in step with MODELS in backend/app/cisco/models.py (the backend validates). */
export const MODELS: Record<string, { type: DeviceType; ports: string[] }> = {
  '2911': { type: 'router', ports: range('GigabitEthernet0/', 0, 2) },
  '1941': { type: 'router', ports: range('GigabitEthernet0/', 0, 1) },
  '2960-24TT': { type: 'l2switch', ports: SWITCH_PORTS },
  '3560-24PS': { type: 'l3switch', ports: SWITCH_PORTS },
  'PC-PT': { type: 'pc', ports: ['FastEthernet0'] },
  'Server-PT': { type: 'server', ports: ['FastEthernet0'] },
};

export const TYPE_LABEL: Record<DeviceType, string> = { router: 'Router', l2switch: 'Layer 2 switch', l3switch: 'Layer 3 switch', pc: 'PC', server: 'Server' };
const PREFIX: Record<DeviceType, string> = { router: 'Router', l2switch: 'Switch', l3switch: 'MLSwitch', pc: 'PC', server: 'Server' };
export const isSwitch = (d: Device) => d.type === 'l2switch' || d.type === 'l3switch';
export const isHost = (d: Device) => d.type === 'pc' || d.type === 'server';
export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;

export function newDevice(type: DeviceType, t: Topology): Device {
  let n = 1;
  while (t.devices.some((d) => d.name === `${PREFIX[type]}${n}`)) n++;
  const model = Object.keys(MODELS).find((m) => MODELS[m].type === type)!;
  const i = t.devices.length;
  return { id: uid('d'), name: `${PREFIX[type]}${n}`, type, model, x: 80 + (i % 6) * 130, y: 60 + (Math.floor(i / 6) % 4) * 90,
    interfaces: type === 'pc' || type === 'server' ? [{ name: 'FastEthernet0' }] : [] };
}

export const freePorts = (t: Topology, d: Device) =>
  MODELS[d.model].ports.filter((p) => !t.links.some((l) => [l.a, l.b].some((e) => e.device === d.id && e.interface === p)));

export function peerOf(t: Topology, d: Device, port: string): { device: Device; port: string; link: Link } | null {
  for (const link of t.links) {
    for (const [here, there] of [[link.a, link.b], [link.b, link.a]]) {
      const device = t.devices.find((x) => x.id === there.device);
      if (here.device === d.id && here.interface === port && device) return { device, port: there.interface, link };
    }
  }
  return null;
}

/** Adds or changes one interface; entries left with no settings are dropped (hosts keep theirs). */
export function setInterface(d: Device, name: string, patch: Partial<Interface>): Device {
  const found = d.interfaces.find((i) => i.name === name);
  const next = { ...(found ?? { name }), ...patch };
  const empty = !isHost(d) && !next.ip && !next.mask && !next.description && !next.shutdown && !next.mode && !next.vlan && !next.allowed_vlans?.length;
  const others = d.interfaces.filter((i) => i.name !== name);
  if (empty && !name.includes('.')) return { ...d, interfaces: others };
  return { ...d, interfaces: found ? d.interfaces.map((i) => (i.name === name ? next : i)) : [...d.interfaces, next] };
}

export const addressed = (d: Device) => [
  ...d.interfaces.filter((i) => i.ip).map((i) => ({ name: i.name, ip: i.ip!, mask: i.mask ?? '' })),
  ...(d.svis ?? []).map((s) => ({ name: `Vlan${s.vlan}`, ip: s.ip, mask: s.mask })),
];
