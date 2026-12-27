"""Strict parsing of uploaded simulation JSON. The app cannot verify where the data came from."""
import ipaddress
import json

from pydantic import ValidationError

from .models import SimulationResult, Topology
from .validation import l3_interfaces

MAX_BYTES = 256 * 1024


class ImportError_(ValueError):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


def _no_duplicates(pairs):
    keys = [k for k, _ in pairs]
    if len(keys) != len(set(keys)):
        raise ValueError("the same key appears twice in one object")
    return dict(pairs)


def _no_constants(name):
    raise ValueError(f"{name} is not allowed in JSON")


def parse_result(raw: bytes) -> SimulationResult:
    if not raw.strip():
        raise ImportError_(["The file is empty."])
    try:
        data = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=_no_duplicates, parse_constant=_no_constants)
    except UnicodeDecodeError:
        raise ImportError_(["The file is not UTF-8 text."]) from None
    except RecursionError:
        raise ImportError_(["The JSON is nested too deeply."]) from None
    except json.JSONDecodeError as e:
        raise ImportError_([f"Not valid JSON: {e.msg} (line {e.lineno}, column {e.colno})."]) from None
    except ValueError as e:
        raise ImportError_([f"Not valid JSON: {e}."]) from None
    if not isinstance(data, dict):
        raise ImportError_(["The top level must be a JSON object."])
    try:
        result = SimulationResult.model_validate(data)
    except ValidationError as e:
        raise ImportError_([f"{'.'.join(map(str, x['loc'])) or 'file'}: {x['msg']}" for x in e.errors()[:20]]) from None
    errors = _contradictions(result)
    if errors:
        raise ImportError_(errors)
    return result


def _contradictions(r: SimulationResult) -> list[str]:
    errors = []
    for n, hop in enumerate(r.hops):
        if hop.ip_address is not None:
            try:
                ipaddress.ip_address(hop.ip_address)
            except ValueError:
                errors.append(f"hops.{n}.ip_address: '{hop.ip_address}' is not an IP address.")
        if hop.status == "reply" and hop.ip_address is None:
            errors.append(f"hops.{n}: a replying hop needs ip_address (use status \"timeout\" otherwise).")
        if hop.status == "timeout" and (hop.ip_address or hop.rtt_ms is not None):
            errors.append(f"hops.{n}: a timed-out hop cannot have an address or RTT.")
    if r.destination_ip:
        try:
            ipaddress.ip_address(r.destination_ip)
        except ValueError:
            errors.append(f"destination_ip: '{r.destination_ip}' is not an IP address.")
    delivery = r.packet_delivery
    if delivery:
        if delivery.received > delivery.sent:
            errors.append("packet_delivery: received is larger than sent.")
        if r.connectivity == "success" and delivery.received == 0:
            errors.append("connectivity is success but no packets were received.")
        if r.connectivity == "failed" and delivery.received > 0:
            errors.append("connectivity is failed but packets were received.")
    if r.simulation_status == "failed" and r.connectivity == "success":
        errors.append("simulation_status is failed but connectivity is success.")
    return errors


def cross_check(result: SimulationResult, topology: Topology | None) -> list[str]:
    """Warnings where the imported data disagrees with the saved design. The data is never changed."""
    if not topology or not topology.devices:
        return ["No saved topology to compare this result with."]
    warnings = []
    by_name = {d.name.lower(): d for d in topology.devices}
    by_ip = {ip: (d, name) for d in topology.devices for name, ip, _ in l3_interfaces(d)}
    for label, name in (("Source", result.source_device), ("Destination", result.destination_device)):
        if name.lower() not in by_name:
            warnings.append(f"{label} device '{name}' is not in the saved topology.")
    destination = by_name.get(result.destination_device.lower())
    if destination and result.destination_ip and by_ip.get(result.destination_ip, (None,))[0] != destination:
        warnings.append(f"{result.destination_ip} is not configured on {destination.name}.")
    for n, hop in enumerate(result.hops, 1):
        if hop.status == "timeout":
            continue
        owner = by_ip.get(hop.ip_address)
        if hop.device and hop.device.lower() not in by_name:
            warnings.append(f"Hop {n}: '{hop.device}' is not in the saved topology.")
        if not owner:
            warnings.append(f"Hop {n}: {hop.ip_address} is not configured in the saved topology.")
        elif hop.device and hop.device.lower() != owner[0].name.lower():
            warnings.append(f"Hop {n}: {hop.ip_address} belongs to {owner[0].name}, not {hop.device}.")
        elif hop.interface and hop.interface != owner[1]:
            warnings.append(f"Hop {n}: {hop.ip_address} is on {owner[1]}, not {hop.interface}.")
    return warnings
