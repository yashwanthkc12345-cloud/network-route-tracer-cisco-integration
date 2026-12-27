export type IpVersion = 'ipv4' | 'ipv6';
export type DataSource = 'demo' | 'live';
export type HopStatus = 'success' | 'timeout' | 'unreachable' | 'pending';
export type TraceStatus = 'running' | 'completed' | 'incomplete' | 'unreachable' | 'stopped' | 'failed';
export type TraceStage = 'resolving' | 'probing' | 'discovering' | 'calculating' | 'done';
export type DemoScenario = 'healthy' | 'silent-hop' | 'unreachable';

export interface Hop {
  hop: number;
  ttl: number;
  ip: string | null;
  hostname: string | null;
  icmpType: number | null;
  icmpCode: number | null;
  rtt: number | null; // milliseconds
  status: HopStatus;
  isDestination: boolean;
}

export interface TraceRequest {
  destination: string;
  ipVersion: IpVersion;
  maxHops: number;
  timeout?: number; // seconds per probe (live mode)
  probesPerHop?: number; // live mode
}

export interface TraceResult extends TraceRequest {
  id: string;
  source: DataSource;
  scenario?: DemoScenario;
  destinationIp: string | null;
  startedAt: string; // ISO 8601
  status: TraceStatus;
  hops: Hop[];
  stage?: TraceStage;
  currentTtl?: number;
  error?: string;
}
