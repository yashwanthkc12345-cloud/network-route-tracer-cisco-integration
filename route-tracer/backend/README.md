# Backend API

Base URL `http://127.0.0.1:8000`. Interactive documentation: `/docs`. Errors are `{"detail": "message"}`.

| Method | Path | Purpose | Codes |
|---|---|---|---|
| GET | `/api/health` | `{status, probe_ready, detail}` | 200 |
| POST | `/api/traceroute` | Start a trace (returns immediately) | 202, 422, 429 |
| GET | `/api/traceroute/{id}` | Current state and results | 200, 404 |
| GET | `/api/traceroute/{id}/events` | Server-Sent Events: full trace on every change | 200, 404 |
| POST | `/api/traceroute/{id}/cancel` | Stop after the probe in flight | 200, 404 |
| GET | `/api/history` | Latest 100 traces, newest first | 200 |
| DELETE | `/api/history/{id}` | Delete a record | 204, 404, 409 |

## Cisco Packet Tracer
| Method | Path | Purpose | Codes |
|---|---|---|---|
| POST | `/api/cisco/topology` | Save the design; returns issues and link status | 200, 422 |
| GET | `/api/cisco/topology` | Saved design (`topology: null` if none) | 200 |
| POST | `/api/cisco/config/generate` | `{}` or `{topology}` to `{files, issues}` | 200, 422 |
| GET | `/api/cisco/config/download/{device_id}` | `.cfg` from the saved design | 200, 400, 404, 422 |
| POST | `/api/cisco/simulation/parse` | tracert/ping text to import JSON (not saved) | 200, 422 |
| POST | `/api/cisco/simulation/import` | Validate and store a JSON file | 201, 409, 413, 415, 422 |
| GET | `/api/cisco/simulation/history` | Imported results | 200 |
| DELETE | `/api/cisco/simulation/history/{id}` | Delete one | 204, 404 |

## Request
```json
{ "destination": "google.com", "ip_version": "IPv4", "max_hops": 20, "timeout": 2, "probes_per_hop": 3 }
```
Limits: `max_hops` 1–64, `timeout` 0.5–5 s, `probes_per_hop` 1–5. Omit `ip_version` to auto-detect (IPv4 preferred).

## Trace fields
`id, destination, destination_ip, ip_version, max_hops, timeout, probes_per_hop, timestamp, status, stage, current_ttl, total_hops, average_rtt, min_rtt, max_rtt, hops[], error`

- `status`: `running`, `completed`, `incomplete` (hop limit), `unreachable`, `cancelled`, `failed`
- `stage`: `resolving`, `probing`, `discovering`, `calculating`, `done`
- hop: `hop, ttl, ip_address, hostname, icmp_type, icmp_code, rtt, status (success|timeout|unreachable), is_destination, probes_sent, probe_rtts[]`
- A hop's `rtt` is the mean of replies from the reported address. If several routers answer one TTL (load balancing), one is shown.
- `average_rtt`, `min_rtt`, `max_rtt` are taken over the hop RTTs.

## How it traces
For TTL 1, 2, 3… Scapy sends ICMP Echo Requests (`IP.ttl` or `IPv6.hlim`).
IPv4: type 11 = router, 0 = destination, 3 = unreachable. IPv6: 3, 129 and 1.

## Limits and safety
Listen on 127.0.0.1 only: there is no login. CORS and Host headers are restricted, 3 traces can run at once
(12 starts per minute), and no shell commands are run. Loopback, link-local and multicast targets are refused.
Raw packets need Administrator/root. Trace only networks you are permitted to test.

## Tests
```bat
pip install -r requirements-dev.txt
python -m pytest -q
```
These are automated tests with fake replies; they send no packets.
