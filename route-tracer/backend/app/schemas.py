"""Request and response models. They define the JSON the frontend receives."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .network_utils import is_valid_hostname, parse_ip

IpVersion = Literal["IPv4", "IPv6"]
HopStatus = Literal["success", "timeout", "unreachable"]
TraceStatus = Literal["running", "completed", "incomplete", "unreachable", "cancelled", "failed"]
Stage = Literal["resolving", "probing", "discovering", "calculating", "done"]


class TraceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    destination: str = Field(min_length=1, max_length=253)
    ip_version: IpVersion | None = None
    max_hops: int = Field(20, ge=1, le=64)
    timeout: float = Field(2.0, ge=0.5, le=5.0)
    probes_per_hop: int = Field(3, ge=1, le=5)

    @field_validator("destination")
    @classmethod
    def valid_destination(cls, value: str) -> str:
        value = value.strip()
        if not parse_ip(value) and not is_valid_hostname(value):
            raise ValueError("Enter a valid hostname or IP address.")
        return value

    @model_validator(mode="after")
    def family_matches(self):
        ip = parse_ip(self.destination)
        if ip and self.ip_version and self.ip_version != f"IPv{ip.version}":
            raise ValueError(f"That is an IPv{ip.version} address. Select IPv{ip.version}.")
        return self


class Hop(BaseModel):
    hop: int
    ttl: int
    ip_address: str | None = None
    hostname: str | None = None
    icmp_type: int | None = None
    icmp_code: int | None = None
    rtt: float | None = None
    status: HopStatus
    is_destination: bool = False
    probes_sent: int = 0
    probe_rtts: list[float] = []


class Trace(BaseModel):
    id: str
    destination: str
    destination_ip: str | None = None
    ip_version: IpVersion | None = None
    max_hops: int
    timeout: float
    probes_per_hop: int
    timestamp: str
    status: TraceStatus = "running"
    stage: Stage = "resolving"
    current_ttl: int = 0
    total_hops: int = 0
    average_rtt: float | None = None
    min_rtt: float | None = None
    max_rtt: float | None = None
    hops: list[Hop] = []
    error: str | None = None
