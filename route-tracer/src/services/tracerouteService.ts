/**
 * Client for the FastAPI + Scapy backend in /backend. The only file that knows the API's JSON shape.
 * Calls reject with ApiError.
 */
import type { Hop, TraceRequest, TraceResult, TraceStage } from '../types';
import { sleep } from './demoService';

const BASE = `${(import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')}/api`;
const REQUEST_TIMEOUT = 15_000;

export type ApiErrorKind = 'network' | 'http' | 'empty' | 'timeout' | 'invalid';
export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, message: string) { super(message); this.name = 'ApiError'; }
}

export async function request(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT);
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel);
  try {
    const res = await fetch(BASE + path, { ...init, signal: controller.signal });
    if (!res.ok) {
      const body = await res.json().catch(() => null) as { detail?: unknown } | null;
      throw new ApiError('http', typeof body?.detail === 'string' ? body.detail : `The backend returned HTTP ${res.status}.`);
    }
    if (res.status === 204) return null;
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); }
    catch { throw new ApiError('invalid', 'The backend did not return JSON.'); }
  } catch (e) {
    if (timedOut) throw new ApiError('timeout', 'The backend took too long to respond.');
    if (e instanceof ApiError || signal?.aborted) throw e;
    throw new ApiError('network', 'Cannot reach the backend. Start it on port 8000 or switch to Demo mode.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

interface ApiHop {
  hop: number; ttl: number; ip_address: string | null; hostname: string | null;
  icmp_type: number | null; icmp_code: number | null; rtt: number | null;
  status: Hop['status']; is_destination: boolean;
}
interface ApiTrace {
  id: string; destination: string; destination_ip: string | null; ip_version: 'IPv4' | 'IPv6' | null;
  max_hops: number; timeout: number; probes_per_hop: number; timestamp: string;
  status: TraceResult['status'] | 'cancelled'; stage: TraceStage; current_ttl: number;
  hops: ApiHop[]; error: string | null;
}

export function toResult(data: unknown): TraceResult {
  if (!data) throw new ApiError('empty', 'The backend returned an empty response.');
  const t = data as ApiTrace;
  if (typeof t.id !== 'string' || typeof t.destination !== 'string' || !Array.isArray(t.hops))
    throw new ApiError('invalid', 'The backend response is missing id, destination or hops.');
  return {
    id: t.id, source: 'live', destination: t.destination, destinationIp: t.destination_ip,
    ipVersion: t.ip_version === 'IPv6' ? 'ipv6' : 'ipv4',
    maxHops: t.max_hops, timeout: t.timeout, probesPerHop: t.probes_per_hop, startedAt: t.timestamp,
    status: t.status === 'cancelled' ? 'stopped' : t.status,
    stage: t.stage, currentTtl: t.current_ttl, error: t.error ?? undefined,
    hops: t.hops.map((h) => ({
      hop: h.hop, ttl: h.ttl, ip: h.ip_address, hostname: h.hostname, icmpType: h.icmp_type,
      icmpCode: h.icmp_code, rtt: h.rtt, status: h.status, isDestination: h.is_destination,
    })),
  };
}

export async function startTrace(req: TraceRequest): Promise<TraceResult> {
  return toResult(await request('/traceroute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      destination: req.destination, ip_version: req.ipVersion === 'ipv6' ? 'IPv6' : 'IPv4',
      max_hops: req.maxHops, timeout: req.timeout ?? 2, probes_per_hop: req.probesPerHop ?? 3,
    }),
  }));
}

export async function cancelTrace(id: string): Promise<void> {
  await request(`/traceroute/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
}

/** Fallback when the event stream drops: poll until the trace ends. */
async function poll(id: string, signal: AbortSignal, onUpdate: (r: TraceResult) => void): Promise<TraceResult> {
  let failures = 0;
  for (;;) {
    try {
      const result = toResult(await request(`/traceroute/${encodeURIComponent(id)}`, {}, signal));
      failures = 0;
      onUpdate(result);
      if (result.status !== 'running') return result;
    } catch (e) {
      if (signal.aborted || ++failures >= 5) throw e;
    }
    await sleep(1000, signal);
  }
}

/** Follows a trace through Server-Sent Events until it finishes. */
export function watchTrace(id: string, signal: AbortSignal, onUpdate: (r: TraceResult) => void): Promise<TraceResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const events = new EventSource(`${BASE}/traceroute/${encodeURIComponent(id)}/events`);
    const abort = () => { events.close(); reject(new DOMException('Aborted', 'AbortError')); };
    signal.addEventListener('abort', abort, { once: true });
    const finish = () => { events.close(); signal.removeEventListener('abort', abort); };
    events.onmessage = (message) => {
      try {
        const result = toResult(JSON.parse(message.data));
        onUpdate(result);
        if (result.status !== 'running') { finish(); resolve(result); }
      } catch (e) { finish(); reject(e); }
    };
    events.onerror = () => { finish(); poll(id, signal, onUpdate).then(resolve, reject); };
  });
}

export interface Health { probeReady: boolean; detail: string }
export async function fetchHealth(): Promise<Health> {
  const data = await request('/health') as { probe_ready?: boolean; detail?: string } | null;
  return { probeReady: !!data?.probe_ready, detail: data?.detail ?? '' };
}

export async function fetchHistory(): Promise<TraceResult[]> {
  const data = await request('/history');
  if (data === null) return [];
  if (!Array.isArray(data)) throw new ApiError('invalid', 'History response must be a JSON array.');
  return data.map(toResult);
}

export async function deleteHistory(id: string): Promise<void> {
  await request(`/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
