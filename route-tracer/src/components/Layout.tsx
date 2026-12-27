import { Activity, Bell, Cable, History, Info, LayoutDashboard, Menu, Moon, Network, Radar, Sun, Table2, Waypoints, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import type { DataSource } from '../types';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tracer', label: 'Route Tracer', icon: Radar },
  { to: '/topology', label: 'Topology', icon: Waypoints },
  { to: '/hops', label: 'Hop Details', icon: Table2 },
  { to: '/latency', label: 'Latency', icon: Activity },
  { to: '/history', label: 'History', icon: History },
  { to: '/cisco', label: 'Packet Tracer', icon: Cable },
  { to: '/about', label: 'About Project', icon: Info },
];

export default function Layout() {
  const { health, theme, setTheme, mode, setMode, running, notices, setNotices, toast, setToast } = useApp();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const { pathname } = useLocation();

  useEffect(() => { setMenu(false); setBell(false); }, [pathname]);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
  }, []);

  return (
    <div className="min-h-screen lg:pl-64">
      {menu && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setMenu(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line/20 bg-panel/95 p-4 transition-all lg:visible lg:translate-x-0 ${menu ? 'translate-x-0' : 'invisible -translate-x-full'}`}>
        <div className="mb-6 flex items-center gap-3">
          <img src="/logo.svg" alt="" className="h-10 w-10" />
          <p className="text-sm font-semibold leading-tight">Network Route Tracer<span className="block text-xs font-normal text-muted">&amp; Latency Visualizer</span></p>
          <button className="icon-btn ml-auto lg:hidden" aria-label="Close menu" onClick={() => setMenu(false)}><X size={18} /></button>
        </div>
        <nav className="space-y-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-gradient-to-r from-blue-600/30 to-purple-600/20 font-semibold text-ink ring-1 ring-cyan-400/40' : 'text-muted hover:bg-line/10 hover:text-ink'}`}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto text-xs leading-relaxed text-muted">East West Institute of Technology<br />Computer Networks · Group 27<br />2026–27</p>
      </aside>

      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-line/20 bg-base/80 px-4 py-3 backdrop-blur-xl sm:px-6">
        <button className="icon-btn lg:hidden" aria-label="Open menu" onClick={() => setMenu(true)}><Menu size={20} /></button>
        <span className="flex items-center gap-2 text-sm" title="Reported by your browser. This is not a trace result.">
          <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-emerald-400' : 'bg-rose-500'} ${running ? 'animate-pulse' : ''}`} />
          <Network size={16} className="text-muted" />
          {online ? 'Online' : 'Offline'}
        </span>
        {mode === 'live' && (
          <span className={`rounded-full border px-3 py-1 text-xs ${health && health !== 'offline' && health.probeReady ? 'border-emerald-500/50 text-emerald-500' : 'border-rose-500/50 text-rose-500'}`}
            title={health && health !== 'offline' ? health.detail : 'Start the Python backend on port 8000.'}>
            {health === null ? 'Checking backend…' : health === 'offline' ? 'Backend unreachable' : health.probeReady ? 'Backend ready' : 'Backend lacks packet access'}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <label className="sr-only" htmlFor="mode">Data source</label>
          <select id="mode" className="input !w-auto" value={mode} disabled={running} onChange={(e) => setMode(e.target.value as DataSource)} title="Demo uses sample data. Live needs the Python backend.">
            <option value="demo">Demo mode</option>
            <option value="live">Live backend</option>
          </select>
          <button className="icon-btn" aria-label="Toggle theme" title="Switch dark / light theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="icon-btn relative" aria-label="Notifications" aria-expanded={bell} title="Notifications" onClick={() => setBell(!bell)}>
            <Bell size={18} />
            {notices.length > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-purple-600 px-1.5 text-[10px] text-white">{notices.length}</span>}
          </button>
        </div>
        {bell && (
          <div className="card absolute right-4 top-full mt-2 max-h-80 w-80 max-w-[calc(100vw-2rem)] overflow-auto !bg-panel">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Notifications</h2>
              <button className="text-xs text-cyan-500 disabled:opacity-40" disabled={!notices.length} onClick={() => setNotices([])}>Clear all</button>
            </div>
            {!notices.length && <p className="text-sm text-muted">No notifications yet.</p>}
            {notices.map((n) => <p key={n.id} className="border-t border-line/20 py-2 text-sm">{n.text}<span className="block text-xs text-muted">{n.time.toLocaleTimeString()}</span></p>)}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
        <div key={pathname} className="fade-in space-y-5"><Outlet /></div>
      </main>

      <div aria-live="polite" className="fixed bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)]">
        {toast && (
          <div className={`card fade-in flex items-center gap-3 !bg-panel !py-3 text-sm ${toast.tone === 'error' ? '!border-rose-500' : toast.tone === 'success' ? '!border-emerald-400' : '!border-cyan-400'}`}>
            {toast.text}
            <button className="icon-btn" aria-label="Dismiss" onClick={() => setToast(null)}><X size={14} /></button>
          </div>
        )}
      </div>
    </div>
  );
}
