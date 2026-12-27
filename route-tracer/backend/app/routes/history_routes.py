"""Stored traces."""
from fastapi import APIRouter, HTTPException, Request, Response

from ..schemas import Trace

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("", response_model=list[Trace])
def list_history(request: Request):
    return request.app.state.history.list()


@router.delete("/{trace_id}", status_code=204)
def delete_history(trace_id: str, request: Request):
    if trace_id in request.app.state.manager.jobs:
        raise HTTPException(409, "Stop this trace before deleting it.")
    if not request.app.state.history.delete(trace_id):
        raise HTTPException(404, "Trace not found.")
    return Response(status_code=204)
