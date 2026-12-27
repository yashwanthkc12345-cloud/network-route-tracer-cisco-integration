# Simulation import guide

## Method 1: paste Command Prompt output
Choose source and destination, paste `tracert` and/or `ping` from the Packet Tracer PC, press
**Convert to JSON**, review, then **Import**.

- Device and interface names are filled in by matching hop addresses to your saved design.
- `*` hops become timeouts. `<1 ms` is a bound, not a value, so no RTT is recorded for it.
- With ping output, connectivity means at least one reply **from the destination**. Without it, the last
  tracert hop must be the destination.
- Router CLI `traceroute` output is not parsed. Use the PC's `tracert`.

## Method 2: upload JSON (UTF-8, at most 256 KB)
This is an **example of the format**, not a simulation result:
```json
{
  "source": "cisco_packet_tracer_import",
  "is_example": true,
  "notes": "EXAMPLE SCHEMA ONLY - not a simulation result.",
  "simulation_status": "completed",
  "source_device": "PC1",
  "destination_device": "Server1",
  "connectivity": "success",
  "hops": [
    {
      "device": "Router1",
      "ip_address": "192.168.1.1",
      "interface": "GigabitEthernet0/0"
    },
    {
      "device": "Router2",
      "ip_address": "10.0.0.2",
      "interface": "GigabitEthernet0/1"
    },
    {
      "device": "Router3",
      "ip_address": "10.0.1.2",
      "interface": "GigabitEthernet0/0"
    }
  ]
}
```
This format is defined by this project. Packet Tracer does not produce it.
Remove `is_example` and `notes` when writing up a real run.

| Field | Required | Value |
|---|---|---|
| `source` | yes | `"cisco_packet_tracer_import"` |
| `simulation_status` | yes | `completed`, `incomplete`, `failed` |
| `source_device`, `destination_device` | yes | text, 1-63 characters |
| `connectivity` | yes | `success`, `failed` |
| `hops` | yes | list, at most 64 |
| `hops[].ip_address` | for replies | IPv4 or IPv6 address |
| `hops[].device`, `.interface` | no | text |
| `hops[].status` | no | `reply` (default) or `timeout` |
| `hops[].rtt_ms` | no | number >= 0, only as shown by Packet Tracer |
| `destination_ip` | no | address |
| `packet_delivery` | no | `{"sent": 4, "received": 3}` |
| `routing` | no | list of `{"device","protocol","network","next_hop"}`; protocol `connected`, `static`, `rip`, `ospf` |
| `mode` | no | `realtime`, `simulation` |
| `captured_at`, `notes`, `raw_output`, `is_example` | no | |

## Rejected
Invalid JSON, duplicate keys, unknown fields, wrong types, bad addresses, negative RTT, and contradictions
(for example `success` with 0 packets received). Nothing is stored when a file is rejected.

## Warnings
If the data disagrees with the saved design (unknown device, address on another device), it is stored
unchanged with a warning.

## API
`POST /api/cisco/simulation/import?filename=x.json` with `Content-Type: application/json` and the file as body.
