"""SQLite storage for the Cisco module. Uses its own tables; traceroute history is untouched."""
import sqlite3
import threading
import uuid
from datetime import datetime, timezone

from .models import SimulationRecord, SimulationResult, Topology

MAX_RECORDS = 200


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class CiscoStore:
    def __init__(self, path: str):
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        with self._lock, self._db:
            self._db.execute("CREATE TABLE IF NOT EXISTS cisco_topology"
                             " (id INTEGER PRIMARY KEY CHECK (id = 1), updated_at TEXT NOT NULL, data TEXT NOT NULL)")
            self._db.execute("CREATE TABLE IF NOT EXISTS cisco_simulations"
                             " (id TEXT PRIMARY KEY, imported_at TEXT NOT NULL, data TEXT NOT NULL)")

    def save_topology(self, topology: Topology) -> str:
        now = _now()
        with self._lock, self._db:
            self._db.execute("INSERT OR REPLACE INTO cisco_topology VALUES (1, ?, ?)", (now, topology.model_dump_json()))
        return now

    def topology(self) -> tuple[Topology | None, str | None]:
        with self._lock:
            row = self._db.execute("SELECT data, updated_at FROM cisco_topology WHERE id = 1").fetchone()
        return (Topology.model_validate_json(row[0]), row[1]) if row else (None, None)

    def add(self, result: SimulationResult, filename: str, warnings: list[str]) -> SimulationRecord:
        record = SimulationRecord(id=f"sim-{uuid.uuid4().hex}", imported_at=_now(), filename=filename,
                                  result=result, warnings=warnings)
        with self._lock, self._db:
            self._db.execute("INSERT INTO cisco_simulations VALUES (?, ?, ?)",
                             (record.id, record.imported_at, record.model_dump_json()))
        return record

    def count(self) -> int:
        with self._lock:
            return self._db.execute("SELECT COUNT(*) FROM cisco_simulations").fetchone()[0]

    def list(self) -> list[SimulationRecord]:
        with self._lock:
            rows = self._db.execute("SELECT data FROM cisco_simulations ORDER BY imported_at DESC").fetchall()
        return [SimulationRecord.model_validate_json(r[0]) for r in rows]

    def delete(self, record_id: str) -> bool:
        with self._lock, self._db:
            return self._db.execute("DELETE FROM cisco_simulations WHERE id = ?", (record_id,)).rowcount > 0

    def close(self) -> None:
        self._db.close()
