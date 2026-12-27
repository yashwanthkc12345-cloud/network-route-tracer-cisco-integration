"""Settings read from environment variables (see .env.example)."""
import os
from dataclasses import dataclass, field


def _list(name: str, default: str) -> list[str]:
    return [v.strip() for v in os.getenv(name, default).split(",") if v.strip()]


@dataclass(frozen=True)
class Settings:
    cors_origins: list[str] = field(default_factory=lambda: _list(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"))
    allowed_hosts: list[str] = field(default_factory=lambda: _list("ALLOWED_HOSTS", "localhost,127.0.0.1"))
    database_path: str = field(default_factory=lambda: os.getenv("DATABASE_PATH", "traceroute_history.db"))
    max_concurrent: int = field(default_factory=lambda: int(os.getenv("MAX_CONCURRENT_TRACES", "3")))
    max_starts_per_minute: int = field(default_factory=lambda: int(os.getenv("MAX_STARTS_PER_MINUTE", "12")))
    resolve_hop_names: bool = field(default_factory=lambda: os.getenv("RESOLVE_HOP_NAMES", "true").lower() == "true")
    log_level: str = field(default_factory=lambda: os.getenv("LOG_LEVEL", "INFO"))
