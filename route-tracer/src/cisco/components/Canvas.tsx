import { Laptop, Network, Router, Server, Waypoints } from 'lucide-react';
import { PointerEvent, useRef, useState } from 'react';
import { addressed, TYPE_LABEL } from '../model';
import type { DrawnPath } from '../path';
import type { DeviceType, LinkStatus, Topology } from '../types';

export const ICONS: Record<DeviceType, typeof Router> = { router: Router, l2switch: Network, l3switch: Waypoints, pc: Laptop, server: Server };
const W = 860, H = 380;
const GREEN = '#10b981', RED = '#f43f5e', GREY = '#8291b4';

interface Props {
  topology: Topology; links: LinkStatus; selected: string | null; onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  result?: { path: DrawnPath; success: boolean };
}

export default function Canvas({ topology, links, selected, onSelect, onMove, result }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const point = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: Math.round(Math.min(W - 45, Math.max(45, p.x))), y: Math.round(Math.min(H - 55, Math.max(30, p.y))) };
  };
  const at = (id: string) => (drag?.id === id && drag.moved ? drag : topology.devices.find((d) => d.id === id)!);
  const motion = result?.path.complete && result.success && !still
    ? result.path.points.map((d, i) => `${i ? 'L' : 'M'}${at(d.id).x},${at(d.id).y}`).join(' ') : '';

  return (
    <div className="overflow-x-auto rounded-xl border border-line/25 bg-base/40">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[700px] touch-none select-none" role="group" aria-label="Network topology"
        onPointerMove={(e) => drag && setDrag({ ...drag, ...point(e), moved: true })}
        onPointerUp={() => { if (drag?.moved) onMove(drag.id, drag.x, drag.y); setDrag(null); }}>
        {topology.links.map((l) => {
          if (!topology.devices.some((d) => d.id === l.a.device) || !topology.devices.some((d) => d.id === l.b.device)) return null;
          const a = at(l.a.device), b = at(l.b.device);
          const onPath = result?.path.links.has(l.id);
          const colour = result ? (onPath ? (result.success ? GREEN : RED) : GREY) : links[l.id] === 'ok' ? GREEN : links[l.id] === 'error' ? RED : GREY;
          const label = (e: typeof l.a, from: { x: number; y: number }, to: { x: number; y: number }) => (
            <text x={from.x + (to.x - from.x) * 0.3} y={from.y + (to.y - from.y) * 0.3 - 5} textAnchor="middle" className="fill-muted text-[9px]">
              {e.interface.replace('GigabitEthernet', 'Gi').replace('FastEthernet', 'Fa')}
            </text>
          );
          return (
            <g key={l.id} data-testid={`link-${l.id}`} data-colour={colour}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colour} strokeWidth={onPath ? 5 : 2.5} strokeDasharray={links[l.id] === 'error' && !result ? '6 4' : undefined} />
              {label(l.a, a, b)}{label(l.b, b, a)}
            </g>
          );
        })}
        {topology.devices.map((d) => {
          const p = at(d.id);
          const Icon = ICONS[d.type];
          return (
            <g key={d.id} transform={`translate(${p.x},${p.y})`} className="cursor-pointer" tabIndex={0} role="button" aria-label={`${d.name}, ${TYPE_LABEL[d.type]}`} aria-pressed={selected === d.id}
              onPointerDown={(e) => { onSelect(d.id); svg.current!.setPointerCapture(e.pointerId); setDrag({ id: d.id, x: p.x, y: p.y, moved: false }); }}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(d.id))}>
              <rect x={-24} y={-22} width={48} height={44} rx={12} className="fill-panel" stroke={selected === d.id ? '#22d3ee' : GREY} strokeWidth={selected === d.id ? 3 : 1.2} />
              <Icon x={-12} y={-12} width={24} height={24} className="text-cyan-500" />
              <text y={36} textAnchor="middle" className="fill-ink text-[11px] font-semibold">{d.name}</text>
              <text y={48} textAnchor="middle" className="fill-muted text-[9px]">{addressed(d)[0]?.ip ?? ''}</text>
            </g>
          );
        })}
        {motion && (
          <circle r="6" fill="#22d3ee" data-testid="packet">
            <animateMotion dur={`${Math.max(2, result!.path.points.length * 0.6)}s`} repeatCount="indefinite" path={motion} />
          </circle>
        )}
      </svg>
    </div>
  );
}
