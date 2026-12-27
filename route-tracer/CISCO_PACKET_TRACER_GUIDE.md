# Cisco Packet Tracer guide

## What the integration is (and is not)
The application and Packet Tracer are connected by **files and copy-paste that you perform**:

    Design here -> download .cfg -> paste into Packet Tracer -> run ping/tracert there
                -> paste the output (or upload JSON) here -> view and compare

The application does not open, control or read Packet Tracer, uses no Cisco API, and does not simulate
packets itself. Imported results are labelled as user-supplied because they cannot be verified.

## The page (sidebar: Packet Tracer)
| Tab | Use |
|---|---|
| Network Topology Designer | Add devices, connect ports, drag, see checks, click a device for details |
| Device Configuration | Addresses, gateways, VLANs, trunks, static routes, RIP, OSPF |
| Cisco CLI Generator | One `.cfg` per router and switch |
| Packet Tracer Instructions | Device list, cabling table and PC settings for *your* design |
| Simulation Result Importer | Upload JSON, or convert pasted `tracert` / `ping` text |
| Simulation History | View, show on map, delete |
| Real Traceroute | The existing Route Tracer |
| Network Comparison | A real trace beside an imported result |

The design is saved in the backend database as you type, so the backend must be running.

## Demonstration with the example
1. Designer → **Load example**: PC1 → Switch1 → Router1 → Router2 → Router3 → Switch2 → Server1 (OSPF).
2. CLI Generator → **Generate configurations** → download all five files
   (copies are in `samples/configs/`).
3. In Packet Tracer place 3 × 2911, 2 × 2960-24TT, 1 × PC-PT, 1 × Server-PT.
4. Cable them as the Instructions tab lists (router-to-router needs a cross-over cable).
5. PC1: `192.168.1.10 / 255.255.255.0`, gateway `192.168.1.1`.
   Server1: `192.168.2.10 / 255.255.255.0`, gateway `192.168.2.1`.
6. Paste each `.cfg` into its device's CLI tab (answer `no` to the setup dialog on routers).
7. Wait for green link lights and `show ip route` to list `O` routes.
8. On PC1: `ping 192.168.2.10` (repeat if the first packets time out), then `tracert 192.168.2.10`.
9. Importer → paste both outputs → **Convert to JSON** → review → **Import**.
10. History → **Show on map**, then open Network Comparison.

Expected `tracert` addresses, from the design: 192.168.1.1, 10.0.0.2, 10.0.1.2, 192.168.2.10.
This is what the addressing implies; it is not a recorded simulation.

## Simulation mode
Switch to Simulation mode (bottom right), filter to ICMP (and ARP), send a ping, then use Capture/Forward.
To record it, choose "simulation" in the importer. Text output still comes from the Command Prompt.

## Saving your .pkt file
Keep the `.pkt` and a screenshot with your project report as evidence that the simulation was run.

## Troubleshooting
| Symptom | Check |
|---|---|
| Link light stays red | Cable type, and `show ip interface brief` for `down` |
| Switch port amber for ~30 s | Normal spanning-tree delay |
| `% Invalid input` while pasting | Device model differs from the design |
| No `O` or `R` routes | Wait, then `show ip protocols` on both neighbours |
| `Request timed out` | PC gateway, and routes in **both** directions |
