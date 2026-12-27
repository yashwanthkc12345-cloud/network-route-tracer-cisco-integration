/** Places an imported result on the drawing. Only reported hops are used; switches between them are inferred from the cabling. */
import { addressed } from './model';
import type { Device, SimResult, Topology } from './types';

export interface DrawnPath { links: Set<string>; points: Device[]; complete: boolean }

function between(t: Topology, from: Device, to: Device): { links: string[]; devices: Device[] } | null {
  const queue = [{ device: from, links: [] as string[], devices: [] as Device[] }];
  const seen = new Set([from.id]);
  while (queue.length) {
    const here = queue.shift()!;
    for (const l of t.links) {
      const other = l.a.device === here.device.id ? l.b.device : l.b.device === here.device.id ? l.a.device : null;
      const device = t.devices.find((d) => d.id === other);
      if (!device || seen.has(device.id)) continue;
      const step = { device, links: [...here.links, l.id], devices: [...here.devices, device] };
      if (device.id === to.id) return step;
      seen.add(device.id);
      // Only switches are invisible to traceroute, so the search never passes through anything else.
      if (device.type === 'l2switch' || device.type === 'l3switch') queue.push(step);
    }
  }
  return null;
}

export function drawnPath(t: Topology, r: SimResult): DrawnPath {
  const byName = (name?: string | null) => t.devices.find((d) => d.name.toLowerCase() === name?.toLowerCase());
  const byIp = (ip?: string | null) => (ip ? t.devices.find((d) => addressed(d).some((a) => a.ip === ip)) : undefined);
  const stops: (Device | undefined)[] = [byName(r.source_device), ...r.hops.map((h) => (h.status === 'timeout' ? undefined : byIp(h.ip_address) ?? byName(h.device)))];
  const destination = byName(r.destination_device);
  if (r.connectivity === 'success' && destination && stops[stops.length - 1]?.id !== destination.id) stops.push(destination);

  const path: DrawnPath = { links: new Set(), points: stops[0] ? [stops[0]] : [], complete: stops.length > 1 };
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i];
    const part = a && b ? between(t, a, b) : null;
    if (!part) { path.complete = false; continue; }
    part.links.forEach((id) => path.links.add(id));
    path.points.push(...part.devices);
  }
  return path;
}
