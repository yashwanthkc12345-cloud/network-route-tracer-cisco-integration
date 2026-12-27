import { Copy, FlaskConical, Inbox, LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';
import { useApp } from '../state/AppContext';
import type { DataSource, HopStatus, TraceStatus } from '../types';

export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold tracking-tight">{title}</h1><p className="text-sm text-muted">{subtitle}</p></div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function SourceBanner({ source }: { source: DataSource }) {
  if (source === 'live') return <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm">Live mode: results are measured by the Python backend with real ICMP probes.</p>;
  return (
    <p className="flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2 text-sm">
      <FlaskConical size={16} className="shrink-0 text-amber-500" />
      <span><strong>Illustrative demo data.</strong> No packets were sent; addresses, hostnames and RTTs are samples.</span>
    </p>
  );
}

export function StatCard({ label, value, icon: Icon, hint }: { label: string; value: string; icon: LucideIcon; hint?: string }) {
  return (
    <div className="card" title={hint}>
      <div className="flex items-center justify-between text-muted"><span className="text-xs font-medium">{label}</span><Icon size={18} className="text-cyan-500" /></div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

const TONES: Record<HopStatus | TraceStatus, string> = {
  success: 'text-emerald-500 border-emerald-500/50', completed: 'text-emerald-500 border-emerald-500/50',
  timeout: 'text-rose-500 border-rose-500/50', unreachable: 'text-rose-500 border-rose-500/50', failed: 'text-rose-500 border-rose-500/50',
  pending: 'text-muted border-line/40', running: 'text-cyan-500 border-cyan-500/50',
  incomplete: 'text-amber-500 border-amber-500/50', stopped: 'text-amber-500 border-amber-500/50',
};
export const StatusBadge = ({ status }: { status: HopStatus | TraceStatus }) => (
  <span className={`inline-block rounded-full border px-2 py-0.5 text-xs capitalize ${TONES[status]}`}>{status}</span>
);

export function CopyButton({ text }: { text: string }) {
  const { copy } = useApp();
  return <button className="icon-btn !p-1" aria-label={`Copy ${text}`} title="Copy IP address" onClick={() => copy(text)}><Copy size={14} /></button>;
}

export function EmptyState({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-12 text-center">
      <Inbox size={36} className="text-muted" />
      <h2 className="font-semibold">{title}</h2>
      <p className="max-w-md text-sm text-muted">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
