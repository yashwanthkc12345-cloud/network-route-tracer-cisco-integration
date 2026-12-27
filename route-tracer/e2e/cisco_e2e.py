"""Browser test of the Packet Tracer page against a running backend and frontend.

Uses MOCKED command output; Packet Tracer is not involved. It overwrites the saved topology, so run the
backend with a throwaway database (DATABASE_PATH=e2e.db). See TESTING.md.
Usage: python cisco_e2e.py [frontend-url] [real-destination-ip]
"""
import json
import os
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"
REAL = sys.argv[2] if len(sys.argv) > 2 else None
SHOTS = Path(os.getenv("SHOTS", tempfile.mkdtemp()))
TRACERT = """Tracing route to 192.168.2.10 over a maximum of 30 hops:

  1   0 ms      0 ms      0 ms      192.168.1.1
  2   0 ms      0 ms      0 ms      10.0.0.2
  3   0 ms      0 ms      0 ms      10.0.1.2
  4   0 ms      0 ms      1 ms      192.168.2.10

Trace complete."""
PING = """Pinging 192.168.2.10 with 32 bytes of data:
Reply from 192.168.2.10: bytes=32 time<1ms TTL=125
Reply from 192.168.2.10: bytes=32 time<1ms TTL=125
Reply from 192.168.2.10: bytes=32 time<1ms TTL=125
Ping statistics for 192.168.2.10:
    Packets: Sent = 4, Received = 3, Lost = 1 (25% loss),"""


def main():
    with sync_playwright() as p:
        page = p.chromium.launch().new_page(viewport={"width": 1440, "height": 1000}, accept_downloads=True)
        problems = []
        page.on("pageerror", lambda e: problems.append(str(e)))
        page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and problems.append(m.text))
        tab = lambda name: page.get_by_role("tab", name=name).click()
        saved = lambda: expect(page.get_by_role("status")).to_have_text("Design saved")

        page.goto(f"{URL}/cisco")
        saved()
        clear = page.get_by_role("button", name="Clear", exact=True)
        if clear.is_enabled():
            clear.click()
            page.get_by_role("button", name="Click again to clear").click()
            saved()

        # Build a small network by hand: PC and router, typed addresses, one link.
        page.get_by_role("button", name="PC", exact=True).click()
        page.get_by_role("button", name="Router", exact=True).click()
        page.get_by_label("From device").select_option(label="PC1")
        page.get_by_label("To device").select_option(label="Router1")
        page.get_by_role("button", name="Connect", exact=True).click()
        tab("Device Configuration")
        page.get_by_label("Device", exact=True).select_option(label="PC1 (PC)")
        page.get_by_label("IP address").fill("192.168.5.10")
        page.get_by_label("Subnet mask").fill("255.255.255.0")
        page.get_by_label("Default gateway").fill("192.168.6.1")
        saved()
        expect(page.get_by_text("gateway 192.168.6.1 is not in the device's subnet").first).to_be_visible()
        page.get_by_label("Default gateway").fill("192.168.5.1")
        page.get_by_label("Device", exact=True).select_option(label="Router1 (Router)")
        page.get_by_label("IP address").first.fill("192.168.5.1")
        page.get_by_label("Subnet mask").first.fill("255.255.255.0")
        saved()
        page.get_by_role("button", name="Add default route").click()
        page.get_by_label("Next hop").fill("192.168.5.254")
        page.get_by_label("RIP version 2").check()
        saved()
        tab("Cisco CLI Generator")
        page.get_by_role("button", name="Generate configurations").click()
        output = page.locator("pre")
        for line in ("ip address 192.168.5.1 255.255.255.0", "ip route 0.0.0.0 0.0.0.0 192.168.5.254", "router rip"):
            expect(output).to_contain_text(line)

        # The example network.
        tab("Network Topology Designer")
        page.get_by_role("button", name="Load example").click()
        page.get_by_role("button", name="Click again to replace").click()
        saved()
        expect(page.locator("[data-testid^=link-][data-colour='#10b981']")).to_have_count(6)
        expect(page.get_by_test_id("packet")).to_have_count(0)  # no imported data, no animation
        page.get_by_role("button", name="Router2, Router").click()
        expect(page.get_by_label("Device details")).to_contain_text("OSPF process 1")
        page.screenshot(path=SHOTS / "designer.png", full_page=True)

        tab("Cisco CLI Generator")
        page.get_by_role("button", name="Generate configurations").click()
        for name in ("Router1", "Router2", "Router3", "Switch1", "Switch2"):
            with page.expect_download() as info:
                page.get_by_role("button", name=f"Download {name}.cfg").click()
            assert f"hostname {name}" in Path(info.value.path()).read_text()

        tab("Packet Tracer Instructions")
        expect(page.get_by_role("cell", name="Copper cross-over").first).to_be_visible()

        tab("Simulation Result Importer")
        upload = page.locator("input[type=file]")
        upload.set_input_files(files=[{"name": "bad.json", "mimeType": "application/json", "buffer": b"{nope"}])
        expect(page.get_by_role("alert")).to_contain_text("Not valid JSON")
        example = Path(__file__).resolve().parents[1] / "samples/example-simulation-result.json"
        upload.set_input_files(str(example))
        expect(page.get_by_label("Imported simulation result")).to_contain_text("EXAMPLE DATA")
        page.get_by_label("tracert output").fill(TRACERT)
        page.get_by_label("ping output").fill(PING)
        page.get_by_role("button", name="Convert to JSON").click()
        draft = page.get_by_label("Review before importing")
        assert json.loads(draft.input_value())["packet_delivery"] == {"sent": 4, "received": 3}
        page.get_by_role("button", name="Import this result").click()
        expect(page.get_by_label("Imported simulation result")).to_contain_text("3 of 4 packets received")
        page.screenshot(path=SHOTS / "import.png", full_page=True)

        tab("Simulation History")
        expect(page.locator("tbody tr")).to_have_count(2)
        page.get_by_role("row").filter(has_text="pasted-output.json").get_by_role("button", name="Show on map").click()
        expect(page.get_by_test_id("packet")).to_have_count(1)
        expect(page.locator("[data-testid^=link-][data-colour='#10b981']")).to_have_count(6)
        page.screenshot(path=SHOTS / "overlay.png", full_page=True)

        failed = json.loads(example.read_text()) | {"connectivity": "failed", "simulation_status": "completed", "hops": [{"ip_address": "192.168.1.1"}]}
        tab("Simulation Result Importer")
        upload.set_input_files(files=[{"name": "failed.json", "mimeType": "application/json", "buffer": json.dumps(failed).encode()}])
        expect(page.get_by_label("Imported simulation result")).to_contain_text("failed.json")
        tab("Simulation History")
        page.get_by_role("row").filter(has_text="failed.json").get_by_role("button", name="Show on map").click()
        expect(page.locator("[data-testid^=link-][data-colour='#f43f5e']")).to_have_count(2)
        expect(page.get_by_test_id("packet")).to_have_count(0)
        tab("Simulation History")
        page.get_by_role("button", name="Delete failed.json").click()
        page.get_by_role("button", name="Delete failed.json").click()
        expect(page.locator("tbody tr")).to_have_count(2)

        if REAL:
            tab("Real Traceroute")
            page.get_by_label("Destination hostname or IP address").fill(REAL)
            page.get_by_role("button", name="Start Trace").click()
            expect(page.get_by_text("completed", exact=True).first).to_be_visible(timeout=60000)
            tab("Network Comparison")
            expect(page.get_by_role("cell", name="Scapy ICMP replies")).to_be_visible()
            page.screenshot(path=SHOTS / "compare.png", full_page=True)
            for label in ("Dashboard", "Topology", "Hop Details", "Latency", "History"):
                page.get_by_role("link", name=label, exact=True).click()
                expect(page.get_by_role("main")).to_contain_text({"Topology": REAL, "Hop Details": "10.99.4.2", "Latency": "RTT per hop"}.get(label, REAL))

        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(f"{URL}/cisco")
        saved()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "page scrolls sideways on a phone"
        page.screenshot(path=SHOTS / "phone.png")
        assert not problems, problems
        print("E2E PASSED. Screenshots:", SHOTS)


if __name__ == "__main__":
    main()
