"""Whole-topology checks. These are static configuration checks; nothing is simulated or sent."""
import ipaddress
import re

from .models import MODELS, Device, Interface, Issue, Topology

_HOSTNAME = re.compile(r"^[A-Za-z]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")
_SUB = re.compile(r"^(.+)\.(\d{1,4})$")
SWITCHES = ("l2switch", "l3switch")
HOSTS = ("pc", "server")


def ipv4(value: str) -> ipaddress.IPv4Address | None:
    try:
        return ipaddress.IPv4Address(value)
    except ValueError:
        return None


def prefix_of(mask: str) -> int | None:
    """Prefix length of a contiguous dotted mask, else None."""
    address = ipv4(mask)
    if address is None:
        return None
    bits = f"{int(address):032b}"
    return None if "01" in bits else bits.count("1")


def network_of(ip: str, mask: str) -> ipaddress.IPv4Network | None:
    length = prefix_of(mask)
    if ipv4(ip) is None or length is None:
        return None
    return ipaddress.ip_network(f"{ip}/{length}", strict=False)


def parent_of(name: str) -> str:
    match = _SUB.match(name)
    return match.group(1) if match else name


def port_mode(device: Device, itf: Interface) -> str:
    return itf.mode or "access"


def l3_interfaces(device: Device) -> list[tuple[str, str, str]]:
    """(name, ip, mask) of every active addressed interface."""
    found = []
    for itf in device.interfaces:
        parent_down = any(p.name == parent_of(itf.name) and p.shutdown for p in device.interfaces)
        if itf.ip and not itf.shutdown and not parent_down and (device.type != "l3switch" or itf.mode == "routed"):
            found.append((itf.name, itf.ip, itf.mask))
    if device.type in SWITCHES:
        found += [(f"Vlan{s.vlan}", s.ip, s.mask) for s in device.svis]
    return found


def connected_networks(device: Device) -> list[ipaddress.IPv4Network]:
    return [n for _, ip, mask in l3_interfaces(device) if (n := network_of(ip, mask))]


class Segments:
    """Broadcast domains: which addressed interfaces can reach each other at Layer 2."""

    def __init__(self, topology: Topology):
        self.devices = {d.id: d for d in topology.devices}
        self.parent: dict = {}
        self.used_links: dict[str, list] = {}
        self._build(topology)

    def find(self, node):
        self.parent.setdefault(node, node)
        while self.parent[node] != node:
            self.parent[node] = self.parent[self.parent[node]]
            node = self.parent[node]
        return node

    def join(self, a, b):
        self.parent[self.find(a)] = self.find(b)

    def _taps(self, device_id: str, name: str) -> dict:
        """Map of 802.1Q tag (None = untagged) to the node that receives it on this port."""
        device = self.devices[device_id]
        itf = next((i for i in device.interfaces if i.name == name), None)
        if itf and itf.shutdown:
            return {}
        if device.type in SWITCHES:
            if itf and itf.mode == "routed":
                return {None: ("if", device_id, name)}
            if itf and itf.mode == "trunk":
                vlans = {v.id for v in device.vlans} | {1}
                if itf.allowed_vlans:
                    vlans &= set(itf.allowed_vlans)
                # VLAN 1 is the native (untagged) VLAN.
                return {(None if v == 1 else v): ("vlan", device_id, v) for v in vlans}
            return {None: ("vlan", device_id, (itf.vlan if itf else None) or 1)}
        taps = {None: ("if", device_id, name)}
        for sub in device.interfaces:
            if parent_of(sub.name) == name and sub.name != name and not sub.shutdown and sub.vlan:
                taps[None if sub.vlan == 1 else sub.vlan] = ("if", device_id, sub.name)
        return taps

    def _build(self, topology: Topology):
        for link in topology.links:
            if link.a.device not in self.devices or link.b.device not in self.devices:
                continue
            a, b = self._taps(link.a.device, link.a.interface), self._taps(link.b.device, link.b.interface)
            shared = set(a) & set(b)
            for tag in shared:
                self.join(a[tag], b[tag])
            self.used_links[link.id] = [a[t] for t in shared]
        for device in topology.devices:
            if device.type in SWITCHES:
                for svi in device.svis:
                    self.join(("if", device.id, f"Vlan{svi.vlan}"), ("vlan", device.id, svi.vlan))

    def members(self) -> dict:
        """segment root -> [(device, interface name, ip, mask)]"""
        groups: dict = {}
        for device in self.devices.values():
            for name, ip, mask in l3_interfaces(device):
                groups.setdefault(self.find(("if", device.id, name)), []).append((device, name, ip, mask))
        return groups


def validate(topology: Topology) -> tuple[list[Issue], dict[str, str]]:
    issues: list[Issue] = []

    def error(message, device: Device | None = None, link: str | None = None):
        issues.append(Issue(severity="error", message=(f"{device.name}: " if device else "") + message,
                            device=device.id if device else None, link=link))

    def warn(message, device: Device | None = None, link: str | None = None):
        issues.append(Issue(severity="warning", message=(f"{device.name}: " if device else "") + message,
                            device=device.id if device else None, link=link))

    devices = {d.id: d for d in topology.devices}
    if len(devices) != len(topology.devices):
        error("Two devices have the same internal id.")
    names = [d.name.lower() for d in topology.devices]
    addresses: dict[str, str] = {}
    router_ids: dict[str, str] = {}

    def check_address(device: Device, where: str, ip: str, mask: str) -> bool:
        address, length = ipv4(ip), prefix_of(mask)
        if address is None:
            error(f"{where}: '{ip}' is not a valid IPv4 address.", device)
            return False
        if length is None:
            error(f"{where}: '{mask}' is not a valid subnet mask.", device)
            return False
        if not 8 <= length <= 30:
            error(f"{where}: use a mask between /8 and /30.", device)
            return False
        first = int(address) >> 24
        if first == 0 or first == 127 or first >= 224 or address.is_link_local:
            error(f"{where}: {ip} cannot be assigned to an interface.", device)
            return False
        net = network_of(ip, mask)
        if address in (net.network_address, net.broadcast_address):
            error(f"{where}: {ip} is the network or broadcast address of {net}.", device)
            return False
        if ip in addresses:
            error(f"{where}: {ip} is already used by {addresses[ip]}.", device)
        addresses[ip] = f"{device.name} {where}"
        return True

    for device in topology.devices:
        if not _HOSTNAME.match(device.name):
            error("name must start with a letter and contain only letters, digits and hyphens.", device)
        if names.count(device.name.lower()) > 1:
            error("device name is used more than once.", device)
        model = MODELS.get(device.model)
        if not model or model[0] != device.type:
            error(f"model '{device.model}' is not a supported {device.type}.", device)
            continue
        ports = model[1]
        vlan_ids = [v.id for v in device.vlans]

        if device.type in HOSTS or device.type == "l2switch":
            if device.static_routes or device.rip.enabled or device.ospf.enabled:
                error("this device cannot run static or dynamic routing.", device)
        if device.type not in SWITCHES and (device.vlans or device.svis):
            error("VLANs can only be configured on switches.", device)
        if device.type == "router" and device.gateway:
            error("a router uses a default route, not a default gateway.", device)
        if len(vlan_ids) != len(set(vlan_ids)):
            error("a VLAN id is listed twice.", device)
        for vlan in device.vlans:
            if not 2 <= vlan.id <= 1001:
                error(f"VLAN {vlan.id} is outside 2-1001.", device)
            if vlan.name and not re.match(r"^[A-Za-z0-9_-]+$", vlan.name):
                error(f"VLAN {vlan.id} name may contain only letters, digits, '-' and '_'.", device)

        seen: set[str] = set()
        for itf in device.interfaces:
            if itf.name in seen:
                error(f"{itf.name} is listed twice.", device)
            seen.add(itf.name)
            sub = _SUB.match(itf.name)
            if sub:
                if device.type != "router" or sub.group(1) not in ports:
                    error(f"{itf.name}: subinterfaces are only supported on router ports.", device)
                if not itf.vlan or not 1 <= itf.vlan <= 1001:
                    error(f"{itf.name}: set the 802.1Q VLAN (1-1001).", device)
            elif itf.name not in ports:
                error(f"{itf.name} does not exist on a {device.model}.", device)
                continue
            if any(c in itf.description for c in "\r\n?") or not itf.description.isprintable():
                error(f"{itf.name}: the description must be one line without '?'.", device)
            if device.type in SWITCHES:
                mode = port_mode(device, itf)
                if mode == "routed":
                    if device.type != "l3switch":
                        error(f"{itf.name}: only a Layer 3 switch has routed ports.", device)
                elif itf.ip or itf.mask:
                    error(f"{itf.name}: a switchport cannot have an IP address. Use a VLAN interface"
                          + (" or routed mode." if device.type == "l3switch" else "."), device)
                if mode == "access" and itf.vlan not in (None, 1) and itf.vlan not in vlan_ids:
                    error(f"{itf.name}: create VLAN {itf.vlan} before assigning it.", device)
                if mode == "trunk":
                    for v in itf.allowed_vlans:
                        if v != 1 and v not in vlan_ids:
                            error(f"{itf.name}: allowed VLAN {v} has not been created.", device)
            elif itf.mode or itf.allowed_vlans or (itf.vlan and not sub):
                error(f"{itf.name}: switchport settings only apply to switches.", device)
            if (itf.ip or itf.mask) and not (device.type in SWITCHES and port_mode(device, itf) != "routed"):
                check_address(device, itf.name, itf.ip, itf.mask)

        svi_vlans = [s.vlan for s in device.svis]
        if len(svi_vlans) != len(set(svi_vlans)):
            error("a VLAN interface is listed twice.", device)
        for svi in device.svis:
            if svi.vlan != 1 and svi.vlan not in vlan_ids:
                error(f"Vlan{svi.vlan}: create VLAN {svi.vlan} first.", device)
            check_address(device, f"Vlan{svi.vlan}", svi.ip, svi.mask)
        if device.type == "l2switch" and len(device.svis) > 1:
            error("a 2960 is managed through one VLAN interface.", device)

        nets = [(name, n) for name, ip, mask in l3_interfaces(device) if (n := network_of(ip, mask))]
        for i, (name, net) in enumerate(nets):
            for other, earlier in nets[:i]:
                if net.overlaps(earlier):
                    error(f"{name} ({net}) overlaps {other} ({earlier}).", device)

        if device.type in HOSTS:
            itf = device.interfaces[0] if device.interfaces else None
            if not itf or not itf.ip:
                error("assign an IP address and subnet mask.", device)
            if not device.gateway:
                warn("no default gateway, so it cannot reach other networks.", device)
        if device.gateway:
            gateway = ipv4(device.gateway)
            if gateway is None:
                error(f"'{device.gateway}' is not a valid gateway address.", device)
            else:
                matching = [n for n in connected_networks(device) if gateway in n]
                if connected_networks(device) and not matching:
                    error(f"gateway {device.gateway} is not in the device's subnet.", device)
                elif any(ip == device.gateway for _, ip, _ in l3_interfaces(device)):
                    error("the gateway cannot be the device's own address.", device)
                elif any(gateway in (n.network_address, n.broadcast_address) for n in matching):
                    error("the gateway cannot be a network or broadcast address.", device)

        routes: set = set()
        for route in device.static_routes:
            label = f"route {route.network} {route.mask}"
            length, net_ip, hop = prefix_of(route.mask), ipv4(route.network), ipv4(route.next_hop)
            if length is None or net_ip is None or hop is None:
                error(f"{label}: enter a valid network, mask and next hop.", device)
                continue
            if network_of(route.network, route.mask).network_address != net_ip:
                error(f"{label}: host bits are set; the network is "
                      f"{network_of(route.network, route.mask).network_address}.", device)
            if (route.network, route.mask, route.next_hop) in routes:
                error(f"{label}: listed twice.", device)
            routes.add((route.network, route.mask, route.next_hop))
            if any(ip == route.next_hop for _, ip, _ in l3_interfaces(device)):
                error(f"{label}: the next hop is this device's own address.", device)
            elif not any(hop in n for n in connected_networks(device)):
                warn(f"{label}: next hop {route.next_hop} is not on a connected network.", device)

        if device.rip.enabled or device.ospf.enabled:
            if not connected_networks(device):
                error("dynamic routing needs at least one addressed interface.", device)
        if device.rip.enabled and device.ospf.enabled:
            warn("both RIP and OSPF are enabled; OSPF routes are preferred.", device)
        if device.ospf.enabled:
            ospf = device.ospf
            if not 1 <= ospf.process_id <= 65535:
                error("OSPF process id must be 1-65535.", device)
            if not 0 <= ospf.area <= 4294967295:
                error("OSPF area is out of range.", device)
            if ospf.router_id:
                if ipv4(ospf.router_id) is None or ospf.router_id == "0.0.0.0":
                    error("OSPF router-id must be written like an IPv4 address.", device)
                elif ospf.router_id in router_ids:
                    error(f"OSPF router-id is also used by {router_ids[ospf.router_id]}.", device)
                router_ids[ospf.router_id] = device.name

    # Cabling
    used: dict[tuple[str, str], str] = {}
    link_ids: set[str] = set()
    for link in topology.links:
        if link.id in link_ids:
            error("Two links have the same id.", link=link.id)
        link_ids.add(link.id)
        if link.a.device == link.b.device:
            error("A link cannot connect a device to itself.", link=link.id)
        for end in (link.a, link.b):
            device = devices.get(end.device)
            if not device:
                error("A link refers to a device that does not exist.", link=link.id)
                continue
            if end.interface not in MODELS.get(device.model, ("", []))[1]:
                error(f"{end.interface} is not a physical port on a {device.model}.", device, link.id)
            if (end.device, end.interface) in used:
                error(f"{end.interface} has more than one cable.", device, link.id)
            used[(end.device, end.interface)] = link.id
            itf = next((i for i in device.interfaces if i.name == end.interface), None)
            if itf and itf.shutdown:
                error(f"{end.interface} is cabled but shut down.", device, link.id)

    segments = Segments(topology)
    for link in topology.links:
        if link.a.device in devices and link.b.device in devices and not segments.used_links.get(link.id):
            error(f"{devices[link.a.device].name} - {devices[link.b.device].name}: no VLAN or untagged traffic "
                  "can cross this link. Check access VLANs, trunks and shutdown state.", link=link.id)

    # Interfaces that share a broadcast domain must share a subnet.
    for root, members in segments.members().items():
        nets = {network_of(ip, mask) for _, _, ip, mask in members} - {None}
        if len(nets) > 1:
            listing = ", ".join(f"{d.name} {n} {ip} {mask}" for d, n, ip, mask in members)
            for link_id, nodes in segments.used_links.items():
                if any(segments.find(node) == root for node in nodes):
                    error(f"Subnet mismatch on one network segment: {listing}.", link=link_id)
                    break
        member_ips = {ip for _, _, ip, _ in members}
        for device, _, _, _ in members:
            if device.type in HOSTS and device.gateway and device.gateway not in member_ips:
                warn(f"no router interface with gateway {device.gateway} is reachable on its segment.", device)

    # Cabled router and host ports need an address.
    for (device_id, port), link_id in used.items():
        device = devices[device_id]
        if device.type == "router" and not any(i.ip and parent_of(i.name) == port for i in device.interfaces):
            error(f"{port} is cabled but has no IP address, so it would stay shut down.", device, link_id)

    bad = {i.link for i in issues if i.severity == "error" and i.link}
    broken = {i.device for i in issues if i.severity == "error" and i.device and not i.link}
    status = {l.id: "error" if l.id in bad or l.a.device in broken or l.b.device in broken else "ok"
              for l in topology.links}
    unique = list({(i.severity, i.message, i.link): i for i in issues}.values())
    return unique, status
