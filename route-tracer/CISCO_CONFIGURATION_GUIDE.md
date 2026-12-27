# Configuration guide

## Supported devices (all Ethernet)
| Type | Packet Tracer model | Ports |
|---|---|---|
| Router | 2911 | Gi0/0-0/2 |
| Router | 1941 | Gi0/0-0/1 |
| Layer 2 switch | 2960-24TT | Fa0/1-24, Gi0/1-2 |
| Layer 3 switch | 3560-24PS | Fa0/1-24, Gi0/1-2 |
| PC, server | PC-PT, Server-PT | FastEthernet0 |

Serial links, IPv6 addressing, DHCP, ACLs and NAT are not included.

## What is generated
- **Router:** hostname, interfaces (description, address, `no shutdown`), dot1Q subinterfaces,
  static and default routes, RIP v2, OSPF.
- **2960:** hostname, VLANs, access and trunk ports, descriptions, VLAN interface, `ip default-gateway`.
- **3560:** the above plus routed ports, several VLAN interfaces, `ip routing`, routes, RIP, OSPF, and
  `switchport trunk encapsulation dot1q` (the 2960 has no such command).
- **PC / server:** no CLI. Their settings are listed on the Instructions tab.

Each file starts with `enable` / `configure terminal` and ends with `end` / `write memory`.
It is meant for a freshly added device: it adds settings and does not remove old ones.

## Routing choices
- **Static:** add a route for every non-connected network on each router, or a default route. Both
  directions are needed for a ping to succeed.
- **RIP:** version 2 with `no auto-summary`. `network` statements are classful, as IOS requires.
- **OSPF:** one `network` statement per connected subnet with a wildcard mask, in the chosen area.
- Interfaces facing only hosts are made passive.
- If a router has a default route and runs RIP or OSPF, `default-information originate` advertises it.

To try static routing with the example, untick OSPF on all three routers and add:
| Router | Destination | Mask | Next hop |
|---|---|---|---|
| Router1 | 192.168.2.0 | 255.255.255.0 | 10.0.0.2 |
| Router2 | 192.168.1.0 | 255.255.255.0 | 10.0.0.1 |
| Router2 | 192.168.2.0 | 255.255.255.0 | 10.0.1.2 |
| Router3 | 192.168.1.0 | 255.255.255.0 | 10.0.1.1 |

## VLANs
- **Router-on-a-stick:** create VLANs on the switch, set host ports to access, the uplink to trunk, then add
  one subinterface per VLAN on the router.
- **Layer 3 switch:** create VLANs and one VLAN interface per VLAN with the gateway address.

## Validation (errors block file generation)
Address and contiguous mask (/8 to /30), no network/broadcast or duplicate addresses, no overlapping subnets
on a device, same subnet across one segment, gateway inside the subnet, ports that exist on the model and have
one cable, VLANs created before use, static routes without host bits, unique names and OSPF router IDs,
and features the device supports. These are static checks, not a simulation, and they do not check
routing reachability.
