export type DeviceType = 'router' | 'l2switch' | 'l3switch' | 'pc' | 'server';
export type PortMode = 'access' | 'trunk' | 'routed';

export interface Interface { name: string; ip?: string; mask?: string; description?: string; shutdown?: boolean; mode?: PortMode | null; vlan?: number | null; allowed_vlans?: number[] }
export interface Vlan { id: number; name?: string }
export interface Svi { vlan: number; ip: string; mask: string }
export interface StaticRoute { network: string; mask: string; next_hop: string }
export interface Device {
  id: string; name: string; type: DeviceType; model: string; x: number; y: number;
  interfaces: Interface[]; gateway?: string; vlans?: Vlan[]; svis?: Svi[]; static_routes?: StaticRoute[];
  rip?: { enabled: boolean }; ospf?: { enabled: boolean; process_id?: number; router_id?: string; area?: number };
}
export interface Endpoint { device: string; interface: string }
export interface Link { id: string; a: Endpoint; b: Endpoint }
export interface Topology { name: string; devices: Device[]; links: Link[] }

export interface Issue { severity: 'error' | 'warning'; message: string; device: string | null; link: string | null }
export type LinkStatus = Record<string, 'ok' | 'error'>;
export interface TopologyState { topology: Topology | null; issues: Issue[]; link_status: LinkStatus }
export interface ConfigFile { device_id: string; filename: string; content: string }

export interface SimHop { device?: string | null; ip_address?: string | null; interface?: string | null; status?: 'reply' | 'timeout'; rtt_ms?: number | null }
export interface SimResult {
  source: 'cisco_packet_tracer_import';
  simulation_status: 'completed' | 'incomplete' | 'failed';
  source_device: string; destination_device: string; destination_ip?: string | null;
  connectivity: 'success' | 'failed';
  hops: SimHop[];
  packet_delivery?: { sent: number; received: number } | null;
  routing?: { device: string; protocol: string; network: string; next_hop?: string | null }[];
  mode?: 'realtime' | 'simulation' | null; captured_at?: string | null; notes?: string | null; raw_output?: string | null; is_example?: boolean;
}
export interface SimRecord { id: string; imported_at: string; filename: string; result: SimResult; warnings: string[] }
