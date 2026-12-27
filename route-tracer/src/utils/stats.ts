import type { Hop } from '../types';

export function latencyStats(hops: Hop[]) {
  const values = hops.flatMap((h) => (h.rtt === null ? [] : [h.rtt]));
  if (!values.length) return { min: null, max: null, avg: null };
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: values.reduce((a, b) => a + b, 0) / values.length,
  };
}

export const ms = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)} ms`);
