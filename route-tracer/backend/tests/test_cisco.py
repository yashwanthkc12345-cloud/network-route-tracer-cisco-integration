"""Cisco module tests. All simulation data here is mocked; Packet Tracer is not involved."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.cisco import importer, pt_output
from app.cisco.generator import generate
from app.cisco.models import Device, ParseRequest, Topology
from app.cisco.validation import prefix_of, validate
from app.config import Settings
from app.main import create_app

ROOT = Path(__file__).resolve().parents[2]
TEMPLATE = json.loads((ROOT / "src/cisco/template.json").read_text())
EXAMPLE = json.loads((ROOT / "samples/example-simulation-result.json").read_text())
M24 = "255.255.255.0"


def topo(change=None) -> Topology:
    data = json.loads(json.dumps(TEMPLATE))
    if change:
        change({d["id"]: d for d in data["devices"]}, data)
    return Topology.model_validate(data)


def errors(topology):
    return [i.message for i in validate(topology)[0] if i.severity == "error"]


def config(topology, name):
    return next(f.content for f in generate(topology) if f.filename == f"{name}.cfg")


def test_template_is_clean():
    issues, links = validate(topo())
    assert issues == [] and set(links.values()) == {"ok"}


@pytest.mark.parametrize("mask,length", [("255.255.255.0", 24), ("255.255.255.252", 30), ("0.0.0.0", 0),
                                         ("255.0.255.0", None), ("0.0.0.255", None), ("24", None)])
def test_masks(mask, length):
    assert prefix_of(mask) == length


@pytest.mark.parametrize("ip,mask,text", [
    ("192.168.1.300", M24, "not a valid IPv4"), ("192.168.1.0", M24, "network or broadcast"),
    ("192.168.1.255", M24, "network or broadcast"), ("192.168.1.10", "255.0.255.0", "not a valid subnet mask"),
    ("127.0.0.5", M24, "cannot be assigned"), ("224.0.0.5", M24, "cannot be assigned"),
    ("192.168.1.1", M24, "already used"), ("192.168.9.10", M24, "gateway 192.168.1.1 is not in")])
def test_bad_addresses(ip, mask, text):
    def change(d, _):
        d["pc1"]["interfaces"][0].update(ip=ip, mask=mask)
    assert any(text in m for m in errors(topo(change)))


def test_subnet_mismatch_marks_link_failed():
    def change(d, _):
        d["r2"]["interfaces"][0]["ip"] = "10.0.9.2"
    t = topo(change)
    assert any("Subnet mismatch" in m for m in errors(t))
    assert validate(t)[1]["l3"] == "error"


def test_overlap_interfaces_cabling_and_names():
    def change(d, data):
        d["r1"]["interfaces"][1].update(ip="192.168.1.77", mask=M24)
        d["r2"]["name"] = "router1"
        d["r3"]["interfaces"].append({"name": "Serial0/0/0"})
        data["links"].append({"id": "l9", "a": {"device": "r1", "interface": "GigabitEthernet0/0"},
                              "b": {"device": "r3", "interface": "GigabitEthernet0/2"}})
    text = " ".join(errors(topo(change)))
    for expected in ("overlaps", "used more than once", "does not exist on a 2911", "more than one cable"):
        assert expected in text


def test_shutdown_port_breaks_link():
    def change(d, _):
        d["sw1"]["interfaces"][0]["shutdown"] = True
    assert validate(topo(change))[1]["l1"] == "error"


def test_router_config_exact():
    text = config(topo(), "Router2")
    body = text[text.index("enable"):]
    assert body == """enable
configure terminal
hostname Router2
no ip domain-lookup
!
interface GigabitEthernet0/1
 description To Router1
 ip address 10.0.0.2 255.255.255.252
 no shutdown
 exit
!
interface GigabitEthernet0/0
 description To Router3
 ip address 10.0.1.1 255.255.255.252
 no shutdown
 exit
!
router ospf 1
 router-id 2.2.2.2
 network 10.0.0.0 0.0.0.3 area 0
 network 10.0.1.0 0.0.0.3 area 0
 exit
!
end
write memory
"""


def test_files_and_switch_config():
    assert [f.filename for f in generate(topo())] == ["Switch1.cfg", "Router1.cfg", "Router2.cfg",
                                                      "Router3.cfg", "Switch2.cfg"]
    text = config(topo(), "Switch1")
    for line in ("hostname Switch1", "interface Vlan1", " ip address 192.168.1.2 255.255.255.0",
                 "ip default-gateway 192.168.1.1", " switchport mode access", " description To PC1"):
        assert line in text
    assert "ip route " not in text and "router " not in text and "encapsulation" not in text
    assert " passive-interface GigabitEthernet0/0" in config(topo(), "Router1")


def test_static_and_default_routes():
    def change(d, _):
        d["r1"]["ospf"] = {"enabled": False}
        d["r1"]["static_routes"] = [{"network": "192.168.2.0", "mask": M24, "next_hop": "10.0.0.2"},
                                    {"network": "0.0.0.0", "mask": "0.0.0.0", "next_hop": "10.0.0.2"}]
    text = config(topo(change), "Router1")
    assert "ip route 192.168.2.0 255.255.255.0 10.0.0.2\n" in text
    assert "ip route 0.0.0.0 0.0.0.0 10.0.0.2\n" in text and "router ospf" not in text


@pytest.mark.parametrize("route,text", [
    ({"network": "192.168.2.5", "mask": M24, "next_hop": "10.0.0.2"}, "host bits"),
    ({"network": "192.168.2.0", "mask": M24, "next_hop": "10.0.0.1"}, "own address"),
    ({"network": "192.168.2.0", "mask": "x", "next_hop": "10.0.0.2"}, "valid network")])
def test_bad_static_routes(route, text):
    def change(d, _):
        d["r1"]["static_routes"] = [route]
    assert any(text in m for m in errors(topo(change)))


def test_rip_uses_classful_networks():
    def change(d, _):
        d["r1"]["ospf"] = {"enabled": False}
        d["r1"]["rip"] = {"enabled": True}
    text = config(topo(change), "Router1")
    assert "router rip\n version 2\n no auto-summary\n network 10.0.0.0\n network 192.168.1.0\n" in text


def test_routing_is_refused_on_layer2_switch():
    def change(d, _):
        d["sw1"]["rip"] = {"enabled": True}
    assert any("cannot run static or dynamic routing" in m for m in errors(topo(change)))


def vlan_lab(switch_model="2960-24TT", switch_type="l2switch") -> Topology:
    """Router-on-a-stick: two VLANs on one switch, one trunk to the router."""
    def pc(n, vlan):
        return {"id": f"pc{n}", "name": f"PC{n}", "type": "pc", "model": "PC-PT", "gateway": f"192.168.{vlan}.1",
                "interfaces": [{"name": "FastEthernet0", "ip": f"192.168.{vlan}.10", "mask": M24}]}

    def link(n, a, ai, b, bi):
        return {"id": f"l{n}", "a": {"device": a, "interface": ai}, "b": {"device": b, "interface": bi}}
    return Topology.model_validate({"devices": [
        pc(1, 10), pc(2, 20),
        {"id": "sw", "name": "SW", "type": switch_type, "model": switch_model,
         "vlans": [{"id": 10, "name": "STAFF"}, {"id": 20, "name": "LAB"}],
         "interfaces": [{"name": "FastEthernet0/1", "mode": "access", "vlan": 10},
                        {"name": "FastEthernet0/2", "mode": "access", "vlan": 20},
                        {"name": "GigabitEthernet0/1", "mode": "trunk", "allowed_vlans": [10, 20]}]},
        {"id": "r", "name": "R1", "type": "router", "model": "2911", "interfaces": [
            {"name": "GigabitEthernet0/0.10", "vlan": 10, "ip": "192.168.10.1", "mask": M24},
            {"name": "GigabitEthernet0/0.20", "vlan": 20, "ip": "192.168.20.1", "mask": M24}]}],
        "links": [link(1, "pc1", "FastEthernet0", "sw", "FastEthernet0/1"),
                  link(2, "pc2", "FastEthernet0", "sw", "FastEthernet0/2"),
                  link(3, "sw", "GigabitEthernet0/1", "r", "GigabitEthernet0/0")]})


def test_vlans_trunk_and_subinterfaces():
    t = vlan_lab()
    assert validate(t)[0] == []
    switch = config(t, "SW")
    assert "vlan 10\n name STAFF\n" in switch and " switchport access vlan 20\n" in switch
    assert " switchport mode trunk\n switchport trunk allowed vlan 10,20\n" in switch
    assert "encapsulation" not in switch
    router = config(t, "R1")
    assert "interface GigabitEthernet0/0.10\n encapsulation dot1Q 10\n ip address 192.168.10.1" in router
    assert "interface GigabitEthernet0/0\n no shutdown\n" in router
    layer3 = config(vlan_lab("3560-24PS", "l3switch"), "SW")
    assert " switchport trunk encapsulation dot1q\n switchport mode trunk\n" in layer3
    assert "ip routing" not in layer3


def test_layer3_switch_inter_vlan_routing():
    t = vlan_lab("3560-24PS", "l3switch")
    data = t.model_dump()
    data["devices"] = data["devices"][:3]
    data["links"] = data["links"][:2]
    data["devices"][2]["svis"] = [{"vlan": 10, "ip": "192.168.10.1", "mask": M24},
                                  {"vlan": 20, "ip": "192.168.20.1", "mask": M24}]
    t = Topology.model_validate(data)
    assert errors(t) == []
    assert "ip routing\n" in config(t, "SW") and "interface Vlan20\n" in config(t, "SW")


def test_wrong_vlan_is_reported():
    data = vlan_lab().model_dump()
    data["devices"][2]["interfaces"][2]["allowed_vlans"] = [20]
    assert any("gateway 192.168.10.1 is reachable" in i.message for i in validate(Topology.model_validate(data))[0])


def test_description_cannot_inject_commands():
    def change(d, _):
        d["r1"]["interfaces"][0]["description"] = "x\nno service password-encryption"
    assert errors(topo(change))
    with pytest.raises(ValueError):
        Device.model_validate({"id": "a", "name": "R", "type": "router", "model": "2911", "command": "reload"})


# ---- import ------------------------------------------------------------------------------------

def test_example_file_parses():
    result = importer.parse_result(json.dumps(EXAMPLE).encode())
    assert result.is_example and [h.device for h in result.hops] == ["Router1", "Router2", "Router3"]
    assert all(h.rtt_ms is None for h in result.hops) and importer.cross_check(result, topo()) == []


@pytest.mark.parametrize("raw,text", [
    (b"", "empty"), (b"{bad", "Not valid JSON"), (b"[]", "JSON object"), (b"\xff\xfe\x00", "UTF-8"),
    (b'{"a":1,"a":2}', "twice"), (b'{"a":NaN}', "not allowed"), (b"[" * 100000, "nested"), (b"{}", "Field required")])
def test_bad_files(raw, text):
    with pytest.raises(importer.ImportError_, match=text):
        importer.parse_result(raw)


@pytest.mark.parametrize("change,text", [
    ({"source": "scapy"}, "source"), ({"extra": 1}, "extra"), ({"connectivity": "maybe"}, "connectivity"),
    ({"hops": [{"ip_address": "999.1.1.1"}]}, "not an IP"), ({"hops": [{"device": "R"}]}, "needs ip_address"),
    ({"hops": [{"ip_address": "10.0.0.1", "rtt_ms": -1}]}, "rtt_ms"),
    ({"hops": [{"ip_address": "10.0.0.1", "rtt_ms": "3"}]}, "rtt_ms"),
    ({"hops": [{"status": "timeout", "rtt_ms": 1}]}, "cannot have"),
    ({"packet_delivery": {"sent": 4, "received": 5}}, "larger than sent"),
    ({"packet_delivery": {"sent": 4, "received": 0}}, "no packets"),
    ({"simulation_status": "failed"}, "simulation_status")])
def test_invalid_data(change, text):
    with pytest.raises(importer.ImportError_, match=text):
        importer.parse_result(json.dumps(EXAMPLE | change).encode())


def test_cross_check_reports_disagreement():
    data = EXAMPLE | {"hops": [{"device": "Router3", "ip_address": "10.0.0.2"}, {"ip_address": "8.8.8.8"}]}
    text = " ".join(importer.cross_check(importer.parse_result(json.dumps(data).encode()), topo()))
    assert "belongs to Router2" in text and "8.8.8.8 is not configured" in text


# Mocked text in the Command Prompt layout; not captured from Packet Tracer.
TRACERT = """C:\\>tracert 192.168.2.10

Tracing route to 192.168.2.10 over a maximum of 30 hops:

  1   0 ms      0 ms      1 ms      192.168.1.1
  2   *         *         *         Request timed out.
  3   1 ms      *         1 ms      10.0.1.2
  4   <1 ms     <1 ms     <1 ms     192.168.2.10

Trace complete.
"""


def ping(received, source="192.168.2.10", tail="bytes=32 time<1ms TTL=125"):
    line = f"Reply from {source}: {tail}\n"
    return (f"Pinging 192.168.2.10 with 32 bytes of data:\n{line * max(received, 1)}"
            f"Ping statistics for 192.168.2.10:\n    Packets: Sent = 4, Received = {received}, Lost = {4 - received}")


def parsed(**kw):
    return pt_output.parse(ParseRequest(source_device="PC1", destination_device="Server1", **kw), topo())


def test_parse_tracert_and_ping():
    data = parsed(tracert_output=TRACERT, ping_output=ping(3))
    assert importer.parse_result(json.dumps(data).encode()).connectivity == "success"
    assert data["packet_delivery"] == {"sent": 4, "received": 3}
    first, silent, third, last = data["hops"]
    assert (first["device"], first["rtt_ms"], silent, third["rtt_ms"]) == ("Router1", 0.33, {"status": "timeout"}, 1)
    assert "rtt_ms" not in last and last["device"] == "Server1"


def test_parse_counts_only_destination_replies():
    data = parsed(ping_output=ping(0, "192.168.1.1", "Destination host unreachable."))
    assert data["connectivity"] == "failed" and data["packet_delivery"]["received"] == 0


@pytest.mark.parametrize("kw", [{}, {"tracert_output": "hello"}, {"ping_output": "Pinging 1.2.3.4"},
                                {"tracert_output": TRACERT, "ping_output": ping(4).replace("2.10", "2.11")}])
def test_parse_refuses_incomplete_text(kw):
    with pytest.raises(pt_output.ParseError):
        parsed(**kw)


def test_incomplete_ping_is_refused():
    text = ping(3).replace("Reply from 192.168.2.10: bytes=32 time<1ms TTL=125\n", "", 1)
    with pytest.raises(pt_output.ParseError, match="do not match"):
        parsed(ping_output=text)


def test_cabled_router_port_without_address_fails():
    def change(d, _):
        d["r1"]["interfaces"] = d["r1"]["interfaces"][1:]
    assert validate(topo(change))[1]["l2"] == "error"


# ---- API ---------------------------------------------------------------------------------------

@pytest.fixture
def client(tmp_path):
    settings = Settings(database_path=str(tmp_path / "c.db"), allowed_hosts=["testserver"])
    with TestClient(create_app(settings)) as c:
        yield c


def test_api_topology_generate_download(client):
    assert client.get("/api/cisco/topology").json()["topology"] is None
    assert client.post("/api/cisco/config/generate", json={}).status_code == 422
    saved = client.post("/api/cisco/topology", json=TEMPLATE)
    assert saved.status_code == 200 and saved.json()["issues"] == []
    assert client.get("/api/cisco/topology").json()["topology"]["name"] == TEMPLATE["name"]
    assert len(client.post("/api/cisco/config/generate", json={}).json()["files"]) == 5
    download = client.get("/api/cisco/config/download/r1")
    assert download.headers["content-disposition"] == 'attachment; filename="Router1.cfg"'
    assert "hostname Router1" in download.text
    assert client.get("/api/cisco/config/download/pc1").status_code == 400
    assert client.get("/api/cisco/config/download/nope").status_code == 404


def test_api_invalid_topology_saves_but_does_not_generate(client):
    broken = json.loads(json.dumps(TEMPLATE))
    broken["devices"][0]["interfaces"][0]["ip"] = "1.2.3"
    assert client.post("/api/cisco/topology", json=broken).json()["issues"]
    assert client.post("/api/cisco/config/generate", json={}).status_code == 422
    assert client.get("/api/cisco/config/download/r1").status_code == 422


def test_api_import_history_delete(client):
    client.post("/api/cisco/topology", json=TEMPLATE)
    send = lambda body, type_="application/json": client.post(
        "/api/cisco/simulation/import?filename=..%2F..%2Fevil%3C%3E.json", content=body,
        headers={"content-type": type_})
    assert send(b"{}", "text/plain").status_code == 415
    assert send(b" " * (importer.MAX_BYTES + 1)).status_code == 413
    bad = send(b"{oops")
    assert bad.status_code == 422 and "Not valid JSON" in bad.json()["detail"]
    created = send(json.dumps(EXAMPLE))
    assert created.status_code == 201 and created.json()["filename"] == "evil__.json"
    history = client.get("/api/cisco/simulation/history").json()
    assert [h["id"] for h in history] == [created.json()["id"]]
    assert client.get("/api/history").json() == []  # never mixed with real traces
    url = f"/api/cisco/simulation/history/{history[0]['id']}"
    assert client.delete(url).status_code == 204
    assert client.delete(url).status_code == 404


def test_api_parse_does_not_save(client):
    body = {"source_device": "PC1", "destination_device": "Server1", "tracert_output": TRACERT}
    assert client.post("/api/cisco/simulation/parse", json=body).status_code == 200
    assert client.get("/api/cisco/simulation/history").json() == []
