"""Cisco Packet Tracer module. Packet Tracer is never contacted: the user runs it by hand."""
import re

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import PlainTextResponse

from ..cisco import importer, pt_output
from ..cisco.generator import CONFIGURABLE, generate, generate_device
from ..cisco.models import (GenerateRequest, GenerateResult, ParseRequest, SimulationRecord, Topology,
                            TopologyState)
from ..cisco.store import MAX_RECORDS
from ..cisco.validation import validate

router = APIRouter(prefix="/api/cisco", tags=["cisco"])


def _state(topology: Topology | None, updated_at: str | None) -> TopologyState:
    if not topology:
        return TopologyState()
    issues, links = validate(topology)
    return TopologyState(topology=topology, updated_at=updated_at, issues=issues, link_status=links)


def _require_valid(topology: Topology) -> list:
    issues, _ = validate(topology)
    errors = [i.message for i in issues if i.severity == "error"]
    if errors:
        more = f" (and {len(errors) - 3} more)" if len(errors) > 3 else ""
        raise HTTPException(422, "Fix the configuration first: " + " ".join(errors[:3]) + more)
    return issues


@router.post("/topology", response_model=TopologyState)
def save_topology(body: Topology, request: Request):
    """Saves drafts too; problems are returned as issues and block configuration generation."""
    return _state(body, request.app.state.cisco.save_topology(body))


@router.get("/topology", response_model=TopologyState)
def get_topology(request: Request):
    return _state(*request.app.state.cisco.topology())


@router.post("/config/generate", response_model=GenerateResult)
def generate_config(body: GenerateRequest, request: Request):
    topology = body.topology or request.app.state.cisco.topology()[0]
    if not topology or not any(d.type in CONFIGURABLE for d in topology.devices):
        raise HTTPException(422, "Add at least one router or switch first.")
    issues = _require_valid(topology)
    return GenerateResult(files=generate(topology), issues=issues)


@router.get("/config/download/{device_id}", response_class=PlainTextResponse)
def download_config(device_id: str, request: Request):
    topology = request.app.state.cisco.topology()[0]
    device = next((d for d in topology.devices if d.id == device_id), None) if topology else None
    if not device:
        raise HTTPException(404, "Device not found in the saved topology.")
    if device.type not in CONFIGURABLE:
        raise HTTPException(400, "PCs and servers have no IOS configuration. Set them in Desktop > IP Configuration.")
    _require_valid(topology)
    # The device name has passed hostname validation, so it is safe in a header.
    return PlainTextResponse(generate_device(device, topology),
                             headers={"Content-Disposition": f'attachment; filename="{device.name}.cfg"'})


@router.post("/simulation/parse")
def parse_output(body: ParseRequest, request: Request):
    """Convert pasted tracert/ping text to the import JSON. Nothing is saved."""
    try:
        return pt_output.parse(body, request.app.state.cisco.topology()[0])
    except pt_output.ParseError as e:
        raise HTTPException(422, str(e)) from None


@router.post("/simulation/import", response_model=SimulationRecord, status_code=201)
async def import_simulation(request: Request, filename: str = "upload.json"):
    """The request body is the JSON file itself. Nothing is written to disk except the validated result."""
    # Requiring this type forces a CORS preflight, so other websites cannot post here.
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        raise HTTPException(415, "Send the file as application/json.")
    raw = bytearray()
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > importer.MAX_BYTES:
            raise HTTPException(413, "The file is larger than 256 KB.")
    store = request.app.state.cisco
    try:
        result = importer.parse_result(bytes(raw))
    except importer.ImportError_ as e:
        raise HTTPException(422, "Invalid simulation file. " + " | ".join(e.errors)) from None
    if store.count() >= MAX_RECORDS:
        raise HTTPException(409, f"History holds {MAX_RECORDS} results. Delete some first.")
    name = re.sub(r"[^A-Za-z0-9._ -]", "_", filename.replace("\\", "/").rsplit("/", 1)[-1])[:80] or "upload.json"
    return store.add(result, name, importer.cross_check(result, store.topology()[0]))


@router.get("/simulation/history", response_model=list[SimulationRecord])
def simulation_history(request: Request):
    return request.app.state.cisco.list()


@router.delete("/simulation/history/{simulation_id}", status_code=204)
def delete_simulation(simulation_id: str, request: Request):
    if not request.app.state.cisco.delete(simulation_id):
        raise HTTPException(404, "Simulation result not found.")
    return Response(status_code=204)
