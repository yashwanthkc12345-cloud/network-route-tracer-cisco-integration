// DEMONSTRATION MODE ONLY. Nothing here touches the network.
// Addresses come from private and documentation ranges (RFC 5737, RFC 3849).
import type { DemoScenario, Hop, TraceRequest, TraceResult } from '../types';
import { isIPv4, isIPv6 } from '../utils/validate';

const PATH = [
  { v4: '192.168.1.1', v6: 'fd00::1', host: 'local-router.demo', rtt: 2.1 },
  { v4: '198.51.100.1', v6: '2001:db8:1::1', host: 'isp-edge.demo', rtt: 9.4 },
  { v4: '198.51.100.34', v6: '2001:db8:2::1', host: 'regional-core.demo', rtt: 17.8 },
  { v4: '203.0.113.9', v6: '2001:db8:3::1', host: 'transit-exchange.demo', rtt: 31.5 },
  { v4: '192.0.2.80', v6: '2001:db8:ffff::80', host: 'destination.demo', rtt: 38.2 },
];

export function demoDestinationIp({ destination, ipVersion }: TraceRequest): string {
  if (isIPv4(destination) || isIPv6(destination)) return destination;
  return ipVersion === 'ipv4' ? PATH[4].v4 : PATH[4].v6;
}

export function buildDemoHops(req: TraceRequest, scenario: DemoScenario): Hop[] {
  const v4 = req.ipVersion === 'ipv4';
  const length = scenario === 'unreachable' ? 8 : PATH.length;
  return Array.from({ length: Math.min(length, req.maxHops) }, (_, i): Hop => {
    const base = { hop: i + 1, ttl: i + 1 };
    const silent = (scenario === 'silent-hop' && i === 2) || (scenario === 'unreachable' && i >= 3);
    if (silent) return { ...base, ip: null, hostname: null, icmpType: null, icmpCode: null, rtt: null, status: 'timeout', isDestination: false };
    const node = PATH[i];
    const isDestination = i === PATH.length - 1;
    const jitter = 0.85 + Math.random() * 0.3;
    return {
      ...base,
      ip: isDestination ? demoDestinationIp(req) : v4 ? node.v4 : node.v6,
      hostname: isDestination ? req.destination : node.host,
      // Time Exceeded from routers, Echo Reply from the destination
      icmpType: isDestination ? (v4 ? 0 : 129) : v4 ? 11 : 3,
      icmpCode: 0,
      rtt: Math.round(node.rtt * jitter * 10) / 10,
      status: 'success',
      isDestination,
    };
  });
}

export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });

export function sampleTrace(): TraceResult {
  const req: TraceRequest = { destination: 'google.com', ipVersion: 'ipv4', maxHops: 30 };
  return {
    ...req, id: crypto.randomUUID(), source: 'demo', scenario: 'healthy', destinationIp: demoDestinationIp(req),
    startedAt: new Date().toISOString(), status: 'completed', hops: buildDemoHops(req, 'healthy'),
  };
}
