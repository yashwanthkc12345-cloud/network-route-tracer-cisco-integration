"""FastAPI application: uvicorn app.main:app --host 127.0.0.1 --port 8000"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .cisco.store import CiscoStore
from .config import Settings
from .history import History
from .network_utils import probe_capability
from .routes import cisco_routes, history_routes, traceroute_routes

log = logging.getLogger("tracer")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.history = History(settings.database_path)
        app.state.history.fail_interrupted()
        app.state.manager = traceroute_routes.TraceManager(settings, app.state.history)
        app.state.cisco = CiscoStore(settings.database_path)
        ready, detail = probe_capability()
        log.log(logging.INFO if ready else logging.WARNING, detail)
        yield
        app.state.manager.shutdown()
        app.state.history.close()
        app.state.cisco.close()

    app = FastAPI(title="Network Route Tracer API", version="1.0.0", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins,
                       allow_methods=["GET", "POST", "DELETE"], allow_headers=["Content-Type"])
    # Rejects requests addressed to other host names (DNS rebinding).
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_: Request, exc: RequestValidationError):
        first = exc.errors()[0]
        where = ".".join(str(p) for p in first["loc"][1:])
        message = first["msg"].removeprefix("Value error, ")
        return JSONResponse({"detail": f"{where}: {message}" if where else message}, status_code=422)

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception):
        log.error("Unhandled error", exc_info=exc)
        return JSONResponse({"detail": "Internal server error."}, status_code=500)

    @app.get("/api/health")
    def health():
        ready, detail = probe_capability()
        return {"status": "ok", "probe_ready": ready, "detail": detail}

    app.include_router(traceroute_routes.router)
    app.include_router(history_routes.router)
    app.include_router(cisco_routes.router)
    return app


app = create_app()
