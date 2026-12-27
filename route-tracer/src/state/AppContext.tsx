import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { buildDemoHops, demoDestinationIp, sampleTrace, sleep } from '../services/demoService';
import { cancelTrace, deleteHistory, fetchHealth, fetchHistory, Health, startTrace, watchTrace } from '../services/tracerouteService';
import type { DataSource, DemoScenario, TraceRequest, TraceResult } from '../types';

export interface Notice { id: number; text: string; tone: 'info' | 'error' | 'success'; time: Date }

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked or full */ }
}

function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => load(key, fallback));
  useEffect(() => save(key, value), [key, value]);
  return [value, setValue] as const;
}

function useAppState() {
  const [theme, setTheme] = useStored<'dark' | 'light'>('rt.theme', 'dark');
  const [mode, setMode] = useStored<DataSource>('rt.dataSource', 'live');
  const [history, setHistory] = useStored<TraceResult[]>('rt.history', []);
  const [result, setResult] = useState<TraceResult | null>(null);
  const [running, setRunning] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [toast, setToast] = useState<Notice | null>(null);
  const controller = useRef<AbortController | null>(null);
  const liveId = useRef<string | null>(null);
  const stopRequested = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [health, setHealth] = useState<Health | 'offline' | null>(null);
  const [liveHistory, setLiveHistory] = useState<TraceResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try { setLiveHistory(await fetchHistory()); setHistoryError(null); }
    catch (e) { setLiveHistory([]); setHistoryError((e as Error).message); }
    setHistoryLoading(false);
  }, []);

  useEffect(() => { document.documentElement.classList.toggle('light', theme === 'light'); }, [theme]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = useCallback((text: string, tone: Notice['tone'] = 'info') => {
    const n = { id: Date.now() + Math.random(), text, tone, time: new Date() };
    setToast(n);
    setNotices((all) => [n, ...all].slice(0, 20));
  }, []);

  const cancelLive = useCallback((id: string) => {
    cancelTrace(id).catch((e: Error) => {
      notify(`Could not stop the trace: ${e.message}`, 'error');
      setStopping(false);
    });
  }, [notify]);

  const stop = useCallback(() => {
    if (mode === 'demo') return controller.current?.abort();
    stopRequested.current = true;
    setStopping(true);
    if (liveId.current) cancelLive(liveId.current);
  }, [mode, cancelLive]);

  const start = useCallback(async (req: TraceRequest, scenario: DemoScenario) => {
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    liveId.current = null;
    stopRequested.current = false;
    setStopping(false);
    const current = () => controller.current === ctl;
    let latest: TraceResult = {
      ...req, id: crypto.randomUUID(), source: mode, scenario: mode === 'demo' ? scenario : undefined,
      destinationIp: null, startedAt: new Date().toISOString(), status: 'running', stage: 'resolving', hops: [],
    };
    const update = (r: TraceResult) => { latest = r; if (current()) setResult(r); };
    update(latest);
    setRunning(true);
    try {
      if (mode === 'demo') {
        const hops = buildDemoHops(req, scenario);
        update({ ...latest, destinationIp: demoDestinationIp(req), stage: 'probing' });
        for (let i = 0; i < hops.length; i++) {
          await sleep(550, ctl.signal);
          update({ ...latest, hops: hops.slice(0, i + 1), stage: 'discovering' });
        }
        update({ ...latest, stage: 'done', status: hops.some((h) => h.isDestination) ? 'completed' : 'incomplete' });
      } else {
        // The POST is never aborted, so we always learn the id of a trace we may need to cancel.
        const started = await startTrace(req);
        if (ctl.signal.aborted) { cancelLive(started.id); return; }
        liveId.current = started.id;
        update(started);
        if (stopRequested.current) cancelLive(started.id);
        await watchTrace(started.id, ctl.signal, update);
      }
      if (!current()) return;
      if (latest.status === 'failed') notify(latest.error ?? 'The trace failed.', 'error');
      else notify(`${mode === 'demo' ? 'Demo trace' : 'Trace'} to ${req.destination}: ${latest.status}.`, latest.status === 'completed' ? 'success' : 'info');
    } catch (e) {
      if (!current()) return;
      if (ctl.signal.aborted) {
        update({ ...latest, status: 'stopped', stage: 'done' });
        notify('Demo trace stopped.');
      } else {
        const message = e instanceof Error ? e.message : 'Unknown error';
        update({ ...latest, status: 'failed', stage: 'done', error: message });
        notify(message, 'error');
      }
    }
    if (!current()) return;
    setRunning(false);
    setStopping(false);
    // Live history is stored by the backend (SQLite); only demo runs are kept in the browser.
    if (latest.source === 'demo') setHistory((all) => [latest, ...all].slice(0, 50));
    else refreshHistory();
  }, [mode, notify, setHistory, cancelLive, refreshHistory]);

  const clear = useCallback(() => {
    if (running && liveId.current) cancelTrace(liveId.current).catch(() => notify('Could not stop the backend trace.', 'error'));
    controller.current?.abort();
    controller.current = null;
    liveId.current = null;
    setRunning(false);
    setStopping(false);
    setResult(null);
  }, [running, notify]);

  const removeRecord = useCallback(async (record: TraceResult) => {
    try {
      if (record.source === 'live') {
        await deleteHistory(record.id);
        setLiveHistory((all) => all.filter((r) => r.id !== record.id));
      } else setHistory((all) => all.filter((r) => r.id !== record.id));
      setResult((r) => (r?.id === record.id ? null : r));
      notify('History record deleted.', 'success');
    } catch (e) { notify((e as Error).message, 'error'); }
  }, [notify, setHistory]);

  // Real and demo results are never shown together.
  useEffect(() => {
    setResult((r) => (r && r.source !== mode ? null : r));
    if (mode !== 'live') return;
    refreshHistory();
    let active = true;
    const check = () => fetchHealth().then((h) => active && setHealth(h), () => active && setHealth('offline'));
    check();
    const timer = setInterval(check, 10_000);
    return () => { active = false; clearInterval(timer); };
  }, [mode, refreshHistory]);

  const open = useCallback((r: TraceResult) => { clear(); setResult(r); }, [clear]);
  const loadSample = useCallback(() => { open(sampleTrace()); notify('Illustrative sample loaded. These are not measurements.'); }, [open, notify]);

  const copy = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); notify(text.length > 60 ? 'Copied to clipboard' : `Copied ${text}`, 'success'); }
    catch { notify('The browser blocked clipboard access.', 'error'); }
  }, [notify]);

  const records = mode === 'live' ? liveHistory : history;

  return { records, removeRecord, refreshHistory, historyLoading, historyError, health, stopping, theme, setTheme, mode, setMode, history, setHistory, result, running, start, stop, clear, open, loadSample, notices, setNotices, toast, setToast, notify, copy };
}

const Context = createContext<ReturnType<typeof useAppState> | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useAppState()}>{children}</Context.Provider>;
}

export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}
