/** Client for /api/cisco. */
import { request } from '../services/tracerouteService';
import type { ConfigFile, SimRecord, Topology, TopologyState } from './types';

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' || body instanceof Blob ? body : JSON.stringify(body) });

export const getTopology = () => request('/cisco/topology') as Promise<TopologyState>;
export const saveTopology = (t: Topology) => request('/cisco/topology', json(t)) as Promise<TopologyState>;
export const generateConfigs = async (t: Topology) => (await request('/cisco/config/generate', json({ topology: t })) as { files: ConfigFile[] }).files;
export const parseOutput = (body: unknown) => request('/cisco/simulation/parse', json(body));
export const importSimulation = (file: Blob | string, filename: string) => request(`/cisco/simulation/import?filename=${encodeURIComponent(filename)}`, json(file)) as Promise<SimRecord>;
export const fetchSimulations = () => request('/cisco/simulation/history') as Promise<SimRecord[]>;
export const deleteSimulation = (id: string) => request(`/cisco/simulation/history/${encodeURIComponent(id)}`, { method: 'DELETE' });

export function saveFile(name: string, content: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
