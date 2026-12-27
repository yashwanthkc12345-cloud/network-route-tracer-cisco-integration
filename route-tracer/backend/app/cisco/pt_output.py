"""Turn text copied from a Packet Tracer PC Command Prompt (tracert, ping) into the import format.

Nothing is filled in that the text does not say, apart from device and interface names looked up
by IP address in the saved topology.
"""
import re

from .models import ParseRequest, Topology
from .validation import l3_interfaces

_IP = r"(\d{1,3}(?:\.\d{1,3}){3})"
_PROBE = r"(\*|<?\d+\s*ms(?:ec)?)"
_HOP = re.compile(rf"^\s*(\d{{1,2}})\s+{_PROBE}\s+{_PROBE}\s+{_PROBE}\s+(.*)$", re.IGNORECASE)
_TRACING = re.compile(rf"Tracing route to\s+(?:\S+\s+\[)?{_IP}", re.IGNORECASE)
_PINGING = re.compile(rf"Pinging\s+(?:\S+\s+\[)?{_IP}", re.IGNORECASE)
_STATS = re.compile(r"Sent\s*=\s*(\d+),\s*Received\s*=\s*(\d+)", re.IGNORECASE)
_REPLY = re.compile(rf"Reply from\s+{_IP}:\s*bytes", re.IGNORECASE)


class ParseError(ValueError):
    pass


def parse(request: ParseRequest, topology: Topology | None) -> dict:
    trace, ping = request.tracert_output, request.ping_output
    if not trace.strip() and not ping.strip():
        raise ParseError("Paste the tracert output, the ping output, or both.")
    owners = {ip: (d.name, name) for d in (topology.devices if topology else []) for name, ip, _ in l3_interfaces(d)}

    hops = []
    for line in trace.splitlines():
        match = _HOP.match(line)
        if not match:
            continue
        if int(match.group(1)) != len(hops) + 1:
            raise ParseError(f"Hop numbers are not consecutive near hop {match.group(1)}. Paste one complete tracert.")
        address = re.search(_IP, match.group(5))
        if not address:
            hops.append({"status": "timeout"})
            continue
        ip = address.group(1)
        hop = {"ip_address": ip, "status": "reply"}
        # "<1 ms" is only an upper bound, so it is not turned into a number.
        times = [float(re.match(r"\d+", t).group()) for t in match.group(2, 3, 4) if t[0].isdigit()]
        if times:
            hop["rtt_ms"] = round(sum(times) / len(times), 2)
        if ip in owners:
            hop["device"], hop["interface"] = owners[ip]
        hops.append(hop)

    destination = None
    for pattern, text in ((_TRACING, trace), (_PINGING, ping)):
        found = pattern.search(text)
        if found:
            if destination and destination != found.group(1):
                raise ParseError("The tracert and ping outputs are for different destinations.")
            destination = found.group(1)
    if trace.strip() and not hops:
        raise ParseError("No hop lines were found in the tracert output.")
    if not destination:
        raise ParseError("Include the 'Tracing route to ...' or 'Pinging ...' line so the destination is known.")

    result = {
        "source": "cisco_packet_tracer_import",
        "source_device": request.source_device,
        "destination_device": request.destination_device,
        "destination_ip": destination,
        "hops": hops,
    }
    reached = bool(hops) and hops[-1].get("ip_address") == destination
    finished = not trace.strip() or "trace complete" in trace.lower()
    stats = _STATS.search(ping)
    if ping.strip():
        if not stats:
            raise ParseError("The ping output is missing its 'Sent = , Received = ' statistics line.")
        sent = int(stats.group(1))
        # Count only replies from the destination: "Reply from <router>: Destination host unreachable" is a failure.
        sources = _REPLY.findall(ping)
        received = sum(1 for ip in sources if ip == destination)
        others = len(sources) - received
        if not int(stats.group(2)) - others <= received <= min(int(stats.group(2)), sent):
            raise ParseError("The ping reply lines do not match its statistics. Paste the complete ping output.")
        result["packet_delivery"] = {"sent": sent, "received": received}
        success = received > 0
    else:
        success = reached
    result["connectivity"] = "success" if success else "failed"
    result["simulation_status"] = "completed" if finished else "incomplete"
    if request.mode:
        result["mode"] = request.mode
    result["notes"] = "Converted from pasted Command Prompt output."
    result["raw_output"] = "\n\n".join(t.strip() for t in (trace, ping) if t.strip())
    return result
