"""Topology and simulation-result models. Field rules that need the whole network live in validation.py."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

DeviceType = Literal["router", "l2switch", "l3switch", "pc", "server"]
PortMode = Literal["access", "trunk", "routed"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


# Device models as they appear in Packet Tracer, with their Ethernet interfaces.
def _range(prefix: str, first: int, last: int) -> list[str]:
    return [f"{prefix}{n}" for n in range(first, last + 1)]


MODELS: dict[str, tuple[str, list[str]]] = {
    "2911": ("router", _range("GigabitEthernet0/", 0, 2)),
    "1941": ("router", _range("GigabitEthernet0/", 0, 1)),
    "2960-24TT": ("l2switch", _range("FastEthernet0/", 1, 24) + _range("GigabitEthernet0/", 1, 2)),
    "3560-24PS": ("l3switch", _range("FastEthernet0/", 1, 24) + _range("GigabitEthernet0/", 1, 2)),
    "PC-PT": ("pc", ["FastEthernet0"]),
    "Server-PT": ("server", ["FastEthernet0"]),
}


class Interface(Strict):
    name: str = Field(max_length=40)
    ip: str = Field("", max_length=15)
    mask: str = Field("", max_length=15)
    description: str = Field("", max_length=80)
    shutdown: bool = False
    mode: PortMode | None = None  # switch ports only
    vlan: int | None = None  # access VLAN, or the dot1Q tag of a router subinterface
    allowed_vlans: list[int] = Field(default_factory=list, max_length=64)  # trunk; empty = all


class Vlan(Strict):
    id: int
    name: str = Field("", max_length=32)


class Svi(Strict):
    """interface Vlan<n>: switch management address, or a routed VLAN on a Layer 3 switch."""
    vlan: int
    ip: str = Field(max_length=15)
    mask: str = Field(max_length=15)


class StaticRoute(Strict):
    network: str = Field(max_length=15)
    mask: str = Field(max_length=15)
    next_hop: str = Field(max_length=15)


class Rip(Strict):
    enabled: bool = False


class Ospf(Strict):
    enabled: bool = False
    process_id: int = 1
    router_id: str = Field("", max_length=15)
    area: int = 0


class Device(Strict):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
    name: str = Field(max_length=63)
    type: DeviceType
    model: str = Field(max_length=20)
    x: float = 0
    y: float = 0
    interfaces: list[Interface] = Field(default_factory=list, max_length=64)
    gateway: str = Field("", max_length=15)  # PC, server, or switch ip default-gateway
    vlans: list[Vlan] = Field(default_factory=list, max_length=64)
    svis: list[Svi] = Field(default_factory=list, max_length=32)
    static_routes: list[StaticRoute] = Field(default_factory=list, max_length=100)
    rip: Rip = Field(default_factory=Rip)
    ospf: Ospf = Field(default_factory=Ospf)


class Endpoint(Strict):
    device: str = Field(max_length=40)
    interface: str = Field(max_length=40)


class Link(Strict):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
    a: Endpoint
    b: Endpoint


class Topology(Strict):
    name: str = Field("My topology", min_length=1, max_length=80)
    devices: list[Device] = Field(default_factory=list, max_length=40)
    links: list[Link] = Field(default_factory=list, max_length=80)


class Issue(BaseModel):
    severity: Literal["error", "warning"]
    message: str
    device: str | None = None  # device id
    link: str | None = None  # link id


class TopologyState(BaseModel):
    topology: Topology | None = None
    updated_at: str | None = None
    issues: list[Issue] = []
    link_status: dict[str, Literal["ok", "error"]] = {}


class GenerateRequest(Strict):
    topology: Topology | None = None  # omitted: use the saved one


class ConfigFile(BaseModel):
    device_id: str
    filename: str
    content: str


class GenerateResult(BaseModel):
    files: list[ConfigFile]
    issues: list[Issue]


# ---- imported simulation results -------------------------------------------------------------

class SimHop(Strict):
    device: str | None = Field(None, max_length=63)
    ip_address: str | None = Field(None, max_length=45)
    interface: str | None = Field(None, max_length=40)
    status: Literal["reply", "timeout"] = "reply"
    rtt_ms: float | None = Field(None, ge=0, le=600_000, strict=True)


class Delivery(Strict):
    sent: int = Field(ge=1, le=10_000, strict=True)
    received: int = Field(ge=0, le=10_000, strict=True)


class SimRoute(Strict):
    device: str = Field(max_length=63)
    protocol: Literal["connected", "static", "rip", "ospf"]
    network: str = Field(max_length=49)
    next_hop: str | None = Field(None, max_length=45)


class SimulationResult(Strict):
    source: Literal["cisco_packet_tracer_import"]
    simulation_status: Literal["completed", "incomplete", "failed"]
    source_device: str = Field(min_length=1, max_length=63)
    destination_device: str = Field(min_length=1, max_length=63)
    destination_ip: str | None = Field(None, max_length=45)
    connectivity: Literal["success", "failed"]
    hops: list[SimHop] = Field(max_length=64)
    packet_delivery: Delivery | None = None
    routing: list[SimRoute] = Field(default_factory=list, max_length=200)
    mode: Literal["realtime", "simulation"] | None = None
    captured_at: str | None = Field(None, max_length=40)
    notes: str | None = Field(None, max_length=500)
    raw_output: str | None = Field(None, max_length=20_000)
    is_example: bool = False


class SimulationRecord(BaseModel):
    id: str
    imported_at: str
    filename: str
    result: SimulationResult
    warnings: list[str] = []


class ParseRequest(Strict):
    source_device: str = Field(min_length=1, max_length=63)
    destination_device: str = Field(min_length=1, max_length=63)
    tracert_output: str = Field("", max_length=15_000)
    ping_output: str = Field("", max_length=4_000)
    mode: Literal["realtime", "simulation"] | None = None
