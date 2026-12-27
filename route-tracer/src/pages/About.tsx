import { ChevronRight } from 'lucide-react';
import { PageHeader } from '../components/ui';

const OBJECTIVES = ['Discover network hops using TTL-limited probes.', 'Measure RTT for each hop.', 'Display the network route.', 'Visualize latency graphically.'];
const TECH = ['Python', 'Scapy', 'ICMP', 'IPv4 and IPv6', 'TTL / Hop Limit', 'Matplotlib', 'React frontend'];
const PIPELINE = ['Probe Sender', 'ICMP Listener', 'Response Parser', 'RTT Calculator', 'Route Table', 'Latency Visualizer'];
const TEAM = [['Shreyas K.P', '1EW24IS078'], ['Rahul V.K', '1EW24IS072'], ['Varun B.L', '1EW25IS406'], ['Yeshwanth K.C', '1EW24IS102']];

export default function About() {
  return (
    <>
      <PageHeader title="About the Project" subtitle="East West Institute of Technology · Computer Networks · 2026–27 · Group 27" />
      <section className="card">
        <h2 className="mb-2 font-semibold">Problem statement</h2>
        <p className="text-sm leading-relaxed">When users access websites or servers, their data passes through several intermediate routers. If network delays or connection failures occur, identifying the exact point of the problem becomes difficult.</p>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card"><h2 className="mb-2 font-semibold">Objectives</h2><ol className="list-decimal space-y-2 pl-5 text-sm">{OBJECTIVES.map((o) => <li key={o}>{o}</li>)}</ol></section>
        <section className="card"><h2 className="mb-3 font-semibold">Technologies</h2><div className="flex flex-wrap gap-2">{TECH.map((t) => <span key={t} className="rounded-full border border-cyan-500/40 px-3 py-1 text-sm">{t}</span>)}</div>
          <p className="mt-3 text-xs text-muted">The backend uses Python, FastAPI and Scapy. Graphs in this web application are drawn with Recharts; Matplotlib is not used.</p></section>
      </div>
      <section className="card">
        <h2 className="mb-3 font-semibold">Architecture</h2>
        <div className="flex flex-wrap items-center gap-2">{PIPELINE.map((p, i) => (
          <span key={p} className="flex items-center gap-2"><span className="rounded-xl border border-purple-500/50 bg-purple-500/10 px-3 py-2 text-sm">{p}</span>{i < PIPELINE.length - 1 && <ChevronRight size={16} className="text-muted" />}</span>
        ))}</div>
      </section>
      <section className="card">
        <h2 className="mb-2 font-semibold">How it works</h2>
        <p className="text-sm leading-relaxed">A probe is sent with TTL 1. The first router reduces it to zero, discards the packet and returns ICMP Time Exceeded, revealing its address. The TTL is then raised by one per step until the destination replies or the hop limit is reached. RTT is the time between sending a probe and receiving its reply. A silent hop is shown as <code>*</code> and does not by itself mean the path is broken.</p>
      </section>
      <section className="card">
        <h2 className="mb-3 font-semibold">Team</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{TEAM.map(([n, usn]) => <div key={usn} className="rounded-xl border border-line/30 p-3"><p className="font-medium">{n}</p><p className="font-mono text-xs text-muted">{usn}</p></div>)}</div>
        <p className="mt-4 text-sm">Project Guide: <strong>Ms. Sharon</strong></p>
      </section>
    </>
  );
}
