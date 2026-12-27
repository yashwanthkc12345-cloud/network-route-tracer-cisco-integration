"""Destination validation, DNS resolution and permission checks. No probes are sent here."""
import ipaddress
import os
import re
import socket

_LABEL = re.compile(r"^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$", re.IGNORECASE)


class TraceError(Exception):
    """An error whose message is safe to show to the user."""


def parse_ip(value: str):
    if "%" in value:  # zone IDs are not supported
        return None
    try:
        return ipaddress.ip_address(value)
    except ValueError:
        return None


def is_valid_hostname(value: str) -> bool:
    if len(value) > 253:
        return False
    labels = value.rstrip(".").split(".")
    if len(labels) < 2 or labels[-1].isdigit():
        return False
    return all(_LABEL.match(label) for label in labels)


def check_allowed(ip: str) -> None:
    address = ipaddress.ip_address(ip)
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        raise TraceError("IPv4-mapped IPv6 addresses are not supported.")
    if (address.is_loopback or address.is_multicast or address.is_unspecified
            or address.is_link_local or ip == "255.255.255.255"):
        raise TraceError("Loopback, link-local, multicast and broadcast addresses cannot be traced.")


def resolve(destination: str, ip_version: str | None) -> tuple[str, str]:
    """Return (ip, "IPv4" | "IPv6"). With no version given, IPv4 is preferred."""
    literal = parse_ip(destination)
    if literal:
        found = f"IPv{literal.version}"
        if ip_version and ip_version != found:
            raise TraceError(f"That is an {found} address, but {ip_version} was selected.")
        check_allowed(str(literal))
        return str(literal), found

    families = {"IPv4": [socket.AF_INET], "IPv6": [socket.AF_INET6],
                None: [socket.AF_INET, socket.AF_INET6]}[ip_version]
    for family in families:
        try:
            info = socket.getaddrinfo(destination, None, family, socket.SOCK_DGRAM)
        except (socket.gaierror, UnicodeError):
            continue
        if info:
            ip = info[0][4][0]
            check_allowed(ip)
            return ip, "IPv4" if family == socket.AF_INET else "IPv6"
    raise TraceError(f"DNS lookup failed: no {ip_version or 'IP'} address found for this hostname.")


def check_route(ip: str, ip_version: str) -> None:
    """Connecting a UDP socket sends nothing but fails when there is no route."""
    family = socket.AF_INET if ip_version == "IPv4" else socket.AF_INET6
    try:
        with socket.socket(family, socket.SOCK_DGRAM) as s:
            s.connect((ip, 33434))
    except OSError:
        raise TraceError(f"This computer has no {ip_version} route to the destination.") from None


def probe_capability() -> tuple[bool, str]:
    """Can this process send raw packets?"""
    if os.name == "nt":
        from scapy.all import conf
        if not conf.use_pcap:
            return False, "Npcap is not installed or not detected."
        return True, "Npcap detected. Run the terminal as Administrator if traces fail."
    try:
        socket.socket(socket.AF_INET, socket.SOCK_RAW, socket.IPPROTO_ICMP).close()
    except OSError:
        return False, "Raw sockets are not permitted. Start the backend with sudo."
    return True, "Raw sockets available."
