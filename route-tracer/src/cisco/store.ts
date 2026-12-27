/** The topology being edited. Every change is saved and re-checked by the backend after a short pause. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getTopology, saveTopology } from './api';
import type { Issue, LinkStatus, Topology, TopologyState } from './types';

const KEY = 'rt.cisco.unsaved';
const EMPTY: Topology = { name: 'My topology', devices: [], links: [] };
const readDraft = (): Topology | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const writeDraft = (t: Topology | null) => { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* storage blocked */ } };

export type SaveState = 'loading' | 'saved' | 'saving' | 'error';

export function useTopology() {
  const [topology, setTopology] = useState<Topology>(EMPTY);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [links, setLinks] = useState<LinkStatus>({});
  const [state, setState] = useState<SaveState>('loading');
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // saves reach the server in order

  const apply = (s: TopologyState) => { setIssues(s.issues); setLinks(s.link_status); };

  const push = useCallback((next: Topology, n: number) => {
    queue.current = queue.current.then(() => saveTopology(next)).then(
      (s) => { if (n !== sequence.current) return; apply(s); setState('saved'); setError(''); writeDraft(null); },
      (e: Error) => { if (n !== sequence.current) return; setState('error'); setError(e.message); },
    );
  }, []);

  const update = useCallback((next: Topology) => {
    const n = ++sequence.current;
    setTopology(next);
    setState('saving');
    writeDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => push(next, n), 400);
  }, [push]);

  useEffect(() => {
    const draft = readDraft();
    if (draft) { update(draft); return; }
    const n = sequence.current;
    getTopology().then(
      (s) => { if (n !== sequence.current) return; setTopology(s.topology ?? EMPTY); apply(s); setState('saved'); },
      (e: Error) => { if (n !== sequence.current) return; setState('error'); setError(e.message); },
    );
  }, [update]);

  return { topology, update, issues, links, state, error, retry: () => update(topology) };
}

export type TopologyStore = ReturnType<typeof useTopology>;
