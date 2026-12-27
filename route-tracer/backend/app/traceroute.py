"""Scapy ICMP traceroute. Every address and RTT comes from a captured reply."""
import logging
import random
import socket
import threading
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from dataclasses import dataclass
from typing import Callable

from scapy.all import ICMP, IP, IPv6, ICMPv6EchoRequest, Raw, conf, sr

from .network_utils import TraceError, check_route, resolve
from .schemas import Hop, Trace

log = logging.getLogger("tracer")
_names = ThreadPoolExecutor(max_workers=8, thread_name_prefix="rdns")


@dataclass
class Reply:
    ip: str
    icmp_type: int
    icmp_code: int
    rtt: float  # milliseconds
    kind: str  # "time_exceeded" | "destination" | "unreachable"


def build_probe(ip: str, ip_version: str, ttl: int, ident: int, seq: int):
    if ip_version == "IPv4":
        return IP(dst=ip, ttl=ttl) / ICMP(type=8, id=ident, seq=seq) / Raw(b"route-tracer")
    return IPv6(dst=ip, hlim=ttl) / ICMPv6EchoRequest(id=ident, seq=seq, data=b"route-tracer")


def classify(packet, ip_version: str) -> tuple[str, int, int, str] | None:
    """Return (source_ip, type, code, kind) for a reply, or None if it is not relevant."""
    if ip_version == "IPv4":
        if IP not in packet or ICMP not in packet:
            return None
        source, icmp_type, code = packet[IP].src, int(packet[ICMP].type), int(packet[ICMP].code)
        kinds = {11: "time_exceeded", 0: "destination", 3: "unreachable"}
    else:
        if IPv6 not in packet:
            return None
        layer = packet[IPv6].payload  # the ICMPv6 header
        icmp_type, code = getattr(layer, "type", None), getattr(layer, "code", None)
        if icmp_type is None or code is None:
            return None
        source, icmp_type, code = packet[IPv6].src, int(icmp_type), int(code)
        kinds = {3: "time_exceeded", 129: "destination", 1: "unreachable"}
    kind = kinds.get(icmp_type)
    return (source, icmp_type, code, kind) if kind else None


def send_probe(packet, ip_version: str, timeout: float) -> Reply | None:
    answered, _ = sr(packet, timeout=timeout, retry=0, verbose=0)
    if not answered:
        return None
    query, answer = answered[0]
    parsed = classify(answer, ip_version)
    if not parsed:
        return None
    source, icmp_type, code, kind = parsed
    rtt = max(0.0, (float(answer.time) - float(query.sent_time)) * 1000)
    return Reply(source, icmp_type, code, round(rtt, 3), kind)


def build_hop(ttl: int, replies: list[Reply], sent: int) -> Hop:
    """Combine the probes for one TTL. RTT is the mean of replies from the reported address."""
    if not replies:
        return Hop(hop=ttl, ttl=ttl, status="timeout", probes_sent=sent)
    # Prefer the destination's answer, then an unreachable notice, then a router.
    order = {"destination": 0, "unreachable": 1, "time_exceeded": 2}
    main = min(replies, key=lambda r: order[r.kind])
    rtts = [r.rtt for r in replies if r.ip == main.ip and r.kind == main.kind]
    return Hop(
        hop=ttl, ttl=ttl, ip_address=main.ip, icmp_type=main.icmp_type, icmp_code=main.icmp_code,
        rtt=round(sum(rtts) / len(rtts), 2), probe_rtts=rtts, probes_sent=sent,
        status="unreachable" if main.kind == "unreachable" else "success",
        is_destination=main.kind == "destination",
    )


def summarise(trace: Trace) -> None:
    values = [h.rtt for h in trace.hops if h.rtt is not None]
    trace.total_hops = len(trace.hops)
    trace.min_rtt = min(values) if values else None
    trace.max_rtt = max(values) if values else None
    trace.average_rtt = round(sum(values) / len(values), 2) if values else None


def reverse_dns(ip: str) -> str | None:
    try:
        return _names.submit(socket.gethostbyaddr, ip).result(timeout=1.0)[0]
    except (OSError, FutureTimeout):
        return None


def run_trace(trace: Trace, cancel: threading.Event, publish: Callable[[Trace], None],
              resolve_names: bool = True) -> None:
    """Blocking; run it in a worker thread. `publish` receives each new state."""
    try:
        ip, version = resolve(trace.destination, trace.ip_version)
        trace.destination_ip, trace.ip_version = ip, version
        check_route(ip, version)
        conf.route.resync()  # the network may have changed since start-up
        conf.route6.resync()
        ident = random.randint(1, 0xFFFF)
        seq = 0
        final = "incomplete"
        for ttl in range(1, trace.max_hops + 1):
            if cancel.is_set():
                break
            trace.current_ttl, trace.stage = ttl, "probing"
            publish(trace)
            replies: list[Reply] = []
            sent = 0
            for _ in range(trace.probes_per_hop):
                if cancel.is_set():
                    break
                seq += 1
                sent += 1
                reply = send_probe(build_probe(ip, version, ttl, ident, seq), version, trace.timeout)
                if reply:
                    replies.append(reply)
            if cancel.is_set() and not replies:
                break  # do not report an interrupted hop as a timeout
            trace.stage = "calculating"
            publish(trace)
            hop = build_hop(ttl, replies, sent)
            if hop.ip_address and resolve_names:
                hop.hostname = reverse_dns(hop.ip_address)
            trace.hops.append(hop)
            summarise(trace)
            trace.stage = "discovering"
            publish(trace)
            if hop.is_destination:
                final = "completed"
                break
            if hop.status == "unreachable":
                final = "unreachable"
                break
        trace.status = "cancelled" if cancel.is_set() else final
    except TraceError as e:
        trace.status, trace.error = "failed", str(e)
    except PermissionError:
        trace.status = "failed"
        trace.error = "Permission denied for raw packets. Run the backend as Administrator or root."
    except Exception:
        log.exception("Trace %s failed", trace.id)
        trace.status = "failed"
        trace.error = "The trace could not be run. Check that Npcap (Windows) is installed and see the backend log."
    finally:
        trace.stage = "done"
        summarise(trace)
        publish(trace)
