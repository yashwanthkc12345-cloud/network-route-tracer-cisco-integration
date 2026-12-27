"""Automated tests. No packets are sent and no network is needed: probes are replaced by fakes."""
import socket
import threading
import time

import pytest
from fastapi.testclient import TestClient
from scapy.all import ICMP, IP, IPv6, ICMPv6DestUnreach, ICMPv6EchoReply, ICMPv6TimeExceeded

from app import network_utils, traceroute
from app.config import Settings
from app.main import create_app
from app.network_utils import TraceError, is_valid_hostname, resolve
from app.schemas import Trace, TraceRequest
from app.traceroute import Reply, build_hop, build_probe, classify, summarise


def reply(ip="192.0.2.1", kind="time_exceeded", rtt=10.0):
    return Reply(ip, 11, 0, rtt, kind)


def new_trace(**kw):
    base = dict(id="t", destination="192.0.2.9", ip_version="IPv4", max_hops=5, timeout=1,
                probes_per_hop=2, timestamp="2026-01-01T00:00:00Z")
    return Trace(**(base | kw))


@pytest.mark.parametrize("packet,version,expected", [
    (IP(src="192.0.2.1") / ICMP(type=11, code=0), "IPv4", "time_exceeded"),
    (IP(src="192.0.2.1") / ICMP(type=0), "IPv4", "destination"),
    (IP(src="192.0.2.1") / ICMP(type=3, code=1), "IPv4", "unreachable"),
    (IPv6(src="2001:db8::1") / ICMPv6TimeExceeded(), "IPv6", "time_exceeded"),
    (IPv6(src="2001:db8::1") / ICMPv6EchoReply(), "IPv6", "destination"),
    (IPv6(src="2001:db8::1") / ICMPv6DestUnreach(), "IPv6", "unreachable"),
])
def test_classify(packet, version, expected):
    assert classify(packet, version)[3] == expected


def test_classify_ignores_other_packets():
    assert classify(IP() / ICMP(type=8), "IPv4") is None


def test_probe_uses_ttl_and_hop_limit():
    assert build_probe("192.0.2.1", "IPv4", 7, 1, 2)[IP].ttl == 7
    assert build_probe("2001:db8::1", "IPv6", 9, 1, 2)[IPv6].hlim == 9


def test_hop_rtt_is_mean_of_replies():
    hop = build_hop(2, [reply(rtt=10), reply(rtt=20)], 3)
    assert (hop.rtt, hop.probes_sent, hop.status) == (15, 3, "success")


def test_silent_hop():
    hop = build_hop(3, [], 3)
    assert (hop.status, hop.ip_address, hop.rtt) == ("timeout", None, None)


def test_summary_skips_silent_hops():
    trace = new_trace(hops=[build_hop(1, [reply(rtt=10)], 1), build_hop(2, [], 1), build_hop(3, [reply(rtt=30)], 1)])
    summarise(trace)
    assert (trace.total_hops, trace.min_rtt, trace.average_rtt, trace.max_rtt) == (3, 10, 20, 30)


@pytest.mark.parametrize("name,valid", [("google.com", True), ("a-b.example.org", True), ("999.1.1.1", False),
                                        ("-bad.com", False), ("http://x.com", False), ("a;rm -rf.com", False)])
def test_hostnames(name, valid):
    assert is_valid_hostname(name) is valid


def test_request_limits():
    for bad in [dict(max_hops=65), dict(timeout=60), dict(probes_per_hop=9), dict(ip_version="IPv6")]:
        with pytest.raises(ValueError):
            TraceRequest(destination="8.8.8.8", **bad)


def test_resolve_literals_and_blocked_addresses():
    assert resolve("8.8.8.8", None) == ("8.8.8.8", "IPv4")
    assert resolve("2001:4860:4860::8888", "IPv6")[1] == "IPv6"
    for address in ["127.0.0.1", "::1", "224.0.0.1", "0.0.0.0", "fe80::1"]:
        with pytest.raises(TraceError):
            resolve(address, None)


def test_dns_failure(monkeypatch):
    def fail(*_):
        raise socket.gaierror
    monkeypatch.setattr(network_utils.socket, "getaddrinfo", fail)
    with pytest.raises(TraceError, match="DNS lookup failed"):
        resolve("no-such-host.invalid", "IPv4")


@pytest.fixture
def fake_network(monkeypatch):
    """Replace packet sending. script[ttl] is a reply or None."""
    script: dict = {}
    delay = [0.0]

    def send(packet, version, timeout):
        time.sleep(delay[0])
        return script.get(packet[IP].ttl)

    monkeypatch.setattr(traceroute, "send_probe", send)
    monkeypatch.setattr(traceroute, "check_route", lambda *_: None)
    return script, delay


def run(trace):
    traceroute.run_trace(trace, threading.Event(), lambda _: None, resolve_names=False)
    return trace


def test_completes_at_destination_past_silent_router(fake_network):
    script, _ = fake_network
    script.update({1: reply(), 3: reply("192.0.2.9", "destination")})
    trace = run(new_trace())
    assert trace.status == "completed"
    assert [h.status for h in trace.hops] == ["success", "timeout", "success"]


def test_stops_at_max_hops(fake_network):
    trace = run(new_trace(max_hops=3))
    assert (trace.status, trace.total_hops, trace.average_rtt) == ("incomplete", 3, None)


def test_stops_when_unreachable(fake_network):
    fake_network[0].update({1: reply(), 2: reply(kind="unreachable")})
    trace = run(new_trace())
    assert (trace.status, trace.total_hops) == ("unreachable", 2)


def test_permission_error_is_safe(monkeypatch):
    def deny(*_):
        raise PermissionError("secret path")
    monkeypatch.setattr(traceroute, "send_probe", deny)
    monkeypatch.setattr(traceroute, "check_route", lambda *_: None)
    trace = run(new_trace())
    assert trace.status == "failed" and "secret" not in trace.error


@pytest.fixture
def settings(tmp_path):
    return Settings(database_path=str(tmp_path / "h.db"), allowed_hosts=["testserver"],
                    max_concurrent=1, resolve_hop_names=False)


def wait_for(client, trace_id):
    for _ in range(200):
        trace = client.get(f"/api/traceroute/{trace_id}").json()
        if trace["status"] != "running":
            return trace
        time.sleep(0.02)
    raise AssertionError("trace did not finish")


def test_api_lifecycle_and_persistence(fake_network, settings):
    fake_network[0][1] = reply("192.0.2.9", "destination")
    body = {"destination": "192.0.2.9", "ip_version": "IPv4"}
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/health").json()["status"] == "ok"
        started = client.post("/api/traceroute", json=body)
        assert started.status_code == 202
        trace_id = started.json()["id"]
        assert wait_for(client, trace_id)["status"] == "completed"
        assert '"completed"' in client.get(f"/api/traceroute/{trace_id}/events").text
    with TestClient(create_app(settings)) as client:  # restart
        assert [t["id"] for t in client.get("/api/history").json()] == [trace_id]
        assert client.delete(f"/api/history/{trace_id}").status_code == 204
        assert client.delete(f"/api/history/{trace_id}").status_code == 404
        assert client.get(f"/api/traceroute/{trace_id}").status_code == 404


def test_cancel_and_concurrency_limit(fake_network, settings):
    fake_network[1][0] = 0.1
    body = {"destination": "192.0.2.9", "max_hops": 30}
    with TestClient(create_app(settings)) as client:
        trace_id = client.post("/api/traceroute", json=body).json()["id"]
        assert client.post("/api/traceroute", json=body).status_code == 429
        assert client.delete(f"/api/history/{trace_id}").status_code == 409
        client.post(f"/api/traceroute/{trace_id}/cancel")
        assert wait_for(client, trace_id)["status"] == "cancelled"


def test_api_rejects_bad_input_and_foreign_hosts(settings):
    with TestClient(create_app(settings)) as client:
        bad = client.post("/api/traceroute", json={"destination": "bad host!"})
        assert bad.status_code == 422 and "valid hostname" in bad.json()["detail"]
        assert client.get("/api/health", headers={"host": "evil.example"}).status_code == 400
        preflight = client.options("/api/traceroute", headers={"origin": "http://evil.example", "access-control-request-method": "POST"})
        assert "access-control-allow-origin" not in preflight.headers


@pytest.mark.parametrize("version,ip,router,error", [
    ("IPv4", "192.0.2.9", IP(src="192.0.2.1") / ICMP(type=11), None),
    ("IPv6", "2001:db8::9", IPv6(src="2001:db8::1") / ICMPv6TimeExceeded(), None),
])
def test_scapy_matches_time_exceeded_to_probe(version, ip, router, error):
    probe = build_probe(ip, version, 1, 1234, 1)
    probe.src = "192.0.2.100" if version == "IPv4" else "2001:db8::100"
    layer = IP if version == "IPv4" else IPv6
    router[layer].dst = probe.src
    quoted = layer(bytes(probe))  # routers quote the packet they discarded
    packet = layer(bytes(router / quoted))
    assert packet.answers(layer(bytes(probe)))
