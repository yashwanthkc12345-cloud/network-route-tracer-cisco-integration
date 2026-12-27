# Test results (27 Dec 2026)

Environment: Linux, Python 3.13, Node 22. **Windows and Cisco Packet Tracer were not tested.**

## Automated: `cd backend && python -m pytest -q`
92 passed: the 29 existing traceroute tests plus 63 Cisco tests (validation, router/switch/VLAN/static/RIP/OSPF
generation, JSON import and rejection, tracert/ping conversion, API, history). Simulation data is mocked.
`npm run build` (type check and production build): passed.

## Browser end to end: `e2e/cisco_e2e.py` (passed)
Real React build against the real backend: design by hand, generate and download, upload, paste and convert,
history, map overlay, delete, comparison, phone width. The command output in it is **mocked**.
Real traceroute ran in the same session across a virtual network of 3 routers on one machine (4 hops, completed)
and appeared on the Dashboard, Topology, Hop Details, Latency and History pages.

To repeat (it overwrites the saved design, so use a throwaway database):
```
set DATABASE_PATH=e2e.db          (backend terminal, before uvicorn)
npm run build && npm run preview
pip install playwright && playwright install chromium
python e2e/cisco_e2e.py http://localhost:4173
```

## Still to do in Cisco Packet Tracer (not done)
The generated commands have not been run on any IOS device or in Packet Tracer.
| Check | Result |
|---|---|
| Example: all five files paste with no `%` errors | |
| Example: `show ip route` lists OSPF routes | |
| Example: PC1 pings Server1; `tracert` shows 192.168.1.1, 10.0.0.2, 10.0.1.2, 192.168.2.10 | |
| Pasted real output converts and imports | |
| RIP instead of OSPF | |
| Static routes instead of OSPF | |
| VLAN lab with trunk (2960 and 3560) | |

---
# Earlier traceroute tests (23 Dec 2026)

Environment: Linux, Python 3.13, Node 22. **Windows was not tested.**

## Automated (no network): `cd backend && python -m pytest -q`
29 passed: reply parsing, Scapy probe/reply matching (IPv4 and IPv6), RTT statistics, validation,
silent hop, hop limit, unreachable, permission error, API lifecycle, persistence across restart,
cancel, concurrency limit, CORS and Host checks.

Frontend `npm run build` (type check + production build): passed.

## Real packets: virtual network on one machine, 3 routers then a destination
These are real Scapy packets through real kernel routing, but not the public internet.

| # | Case | Result |
|---|---|---|
| 1 | Hostname (local hosts entry) | Completed, 4 hops |
| 2 | IPv4 address | Completed, 4 hops |
| 3 | IPv6 address | **Not tested with real packets** (test kernel has no IPv6) |
| 4 | Invalid hostname | 422 for bad syntax; "DNS lookup failed" for unknown name |
| 5 | Unreachable destination | `unreachable`, ICMP type 3 code 1 |
| 6 | Silent router | Hop 2 `timeout`, later hops found |
| 7 | Maximum hop limit 2 | `incomplete` |
| 8 | Probe timeout | Silent hops time out and the trace continues |
| 9 | Stop active trace (browser) | Stopped in about 1.2 s; partial hops kept |
| 10 | History persistence | Records remain after backend restart |
| 11 | Browser to backend | Table, topology, graphs, dashboard, history updated |
| 12 | Backend down, then restarted | Error shown, next trace succeeded |

## Still to check on your Windows laptop
1. Trace `8.8.8.8` and compare the routers with `tracert -d 8.8.8.8` (paths can differ slightly).
2. Trace `google.com`, then Stop a long trace.
3. If your network has IPv6, trace `2001:4860:4860::8888` with IPv6 selected.
