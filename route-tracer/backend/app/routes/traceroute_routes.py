"""Start, watch and cancel traces."""
import asyncio
import threading
import time
import uuid
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from .. import traceroute
from ..config import Settings
from ..history import History
from ..schemas import Trace, TraceRequest

router = APIRouter(prefix="/api/traceroute", tags=["traceroute"])


@dataclass
class Job:
    snapshot: Trace
    cancel: threading.Event = field(default_factory=threading.Event)


class TraceManager:
    """Runs traces in a small thread pool so the API stays responsive."""

    def __init__(self, settings: Settings, history: History):
        self.settings, self.history = settings, history
        self.jobs: dict[str, Job] = {}  # active traces only
        self.starts: deque[float] = deque()
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(max_workers=settings.max_concurrent, thread_name_prefix="trace")

    def start(self, req: TraceRequest) -> Trace:
        with self.lock:
            now = time.monotonic()
            while self.starts and now - self.starts[0] > 60:
                self.starts.popleft()
            if len(self.jobs) >= self.settings.max_concurrent:
                raise HTTPException(429, "Too many traces are running. Wait or stop one.")
            if len(self.starts) >= self.settings.max_starts_per_minute:
                raise HTTPException(429, "Too many traces started. Try again in a minute.")
            self.starts.append(now)
            trace = Trace(id=f"trace-{uuid.uuid4().hex}", timestamp=datetime.now(timezone.utc).isoformat(),
                          **req.model_dump())
            job = Job(trace.model_copy(deep=True))
            self.jobs[trace.id] = job
        self.history.save(trace)
        self.pool.submit(self._run, job, trace)
        return job.snapshot

    def _run(self, job: Job, trace: Trace) -> None:
        def publish(state: Trace) -> None:
            job.snapshot = state.model_copy(deep=True)  # readers never see a half-updated object
            if state.stage in ("discovering", "done"):
                self.history.save(job.snapshot)

        try:
            traceroute.run_trace(trace, job.cancel, publish, self.settings.resolve_hop_names)
        finally:
            with self.lock:
                self.jobs.pop(trace.id, None)

    def get(self, trace_id: str) -> Trace:
        job = self.jobs.get(trace_id)
        trace = job.snapshot if job else self.history.get(trace_id)
        if not trace:
            raise HTTPException(404, "Trace not found.")
        return trace

    def cancel(self, trace_id: str) -> Trace:
        job = self.jobs.get(trace_id)
        if job:
            job.cancel.set()
        return self.get(trace_id)

    def shutdown(self) -> None:
        for job in list(self.jobs.values()):
            job.cancel.set()
        self.pool.shutdown(wait=True)


@router.post("", response_model=Trace, status_code=202)
def start_trace(body: TraceRequest, request: Request):
    return request.app.state.manager.start(body)


@router.get("/{trace_id}", response_model=Trace)
def get_trace(trace_id: str, request: Request):
    return request.app.state.manager.get(trace_id)


@router.post("/{trace_id}/cancel", response_model=Trace)
def cancel_trace(trace_id: str, request: Request):
    """Ask a trace to stop. It ends after the probe in flight (at most `timeout` seconds)."""
    return request.app.state.manager.cancel(trace_id)


@router.get("/{trace_id}/events")
async def trace_events(trace_id: str, request: Request):
    """Server-Sent Events: the full trace is sent each time it changes."""
    manager: TraceManager = request.app.state.manager
    manager.get(trace_id)  # 404 before the stream starts

    async def stream():
        last, idle = "", 0
        while not await request.is_disconnected():
            try:
                trace = manager.get(trace_id)
            except HTTPException:
                return
            data = trace.model_dump_json()
            if data != last:
                last, idle = data, 0
                yield f"data: {data}\n\n"
            if trace.status != "running":
                return
            await asyncio.sleep(0.2)
            idle += 1
            if idle >= 50:
                idle = 0
                yield ": keep-alive\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
