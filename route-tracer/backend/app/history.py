"""SQLite storage for traces."""
import sqlite3
import threading

from .schemas import Trace

_COLUMNS = ("id", "destination", "destination_ip", "ip_version", "timestamp", "total_hops",
            "average_rtt", "min_rtt", "max_rtt", "status")


class History:
    def __init__(self, path: str):
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        with self._lock, self._db:
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS traces (id TEXT PRIMARY KEY, destination TEXT NOT NULL,"
                " destination_ip TEXT, ip_version TEXT, timestamp TEXT NOT NULL, total_hops INTEGER,"
                " average_rtt REAL, min_rtt REAL, max_rtt REAL, status TEXT NOT NULL, data TEXT NOT NULL)")

    def save(self, trace: Trace) -> None:
        values = [getattr(trace, c) for c in _COLUMNS] + [trace.model_dump_json()]
        marks = ",".join("?" * len(values))
        with self._lock, self._db:
            self._db.execute(f"INSERT OR REPLACE INTO traces ({','.join(_COLUMNS)},data) VALUES ({marks})", values)

    def get(self, trace_id: str) -> Trace | None:
        with self._lock:
            row = self._db.execute("SELECT data FROM traces WHERE id = ?", (trace_id,)).fetchone()
        return Trace.model_validate_json(row[0]) if row else None

    def list(self, limit: int = 100) -> list[Trace]:
        with self._lock:
            rows = self._db.execute("SELECT data FROM traces ORDER BY timestamp DESC LIMIT ?", (limit,)).fetchall()
        return [Trace.model_validate_json(r[0]) for r in rows]

    def delete(self, trace_id: str) -> bool:
        with self._lock, self._db:
            return self._db.execute("DELETE FROM traces WHERE id = ?", (trace_id,)).rowcount > 0

    def fail_interrupted(self) -> None:
        """Traces still 'running' at start-up were cut off by a restart."""
        for trace in self.list(limit=-1):
            if trace.status == "running":
                trace.status, trace.stage = "failed", "done"
                trace.error = "The backend stopped before this trace finished."
                self.save(trace)

    def close(self) -> None:
        self._db.close()
