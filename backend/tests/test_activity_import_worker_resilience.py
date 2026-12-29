import asyncio
from types import SimpleNamespace

from app.activity_import_worker import ActivityImportQueueWorker
from app.config import Settings
from sqlalchemy.exc import TimeoutError as DatabaseTimeout


def test_queue_worker_retries_after_database_timeout(monkeypatch):
    async def exercise():
        worker = ActivityImportQueueWorker(settings=None, poll_seconds=0.001)
        attempts = []

        def process_one():
            attempts.append(1)
            if len(attempts) == 1:
                raise DatabaseTimeout("database pool temporarily exhausted")
            worker._stop.set()
            return True

        monkeypatch.setattr(worker, "_process_one", process_one)
        await asyncio.wait_for(worker._run(), timeout=1)
        assert len(attempts) == 2

    asyncio.run(exercise())


def test_queue_worker_releases_all_db_connections_before_external_processing(monkeypatch):
    class Connection:
        def __init__(self, engine):
            self.engine = engine
            self.closed = False

        def scalar(self, _query):
            return True

        def close(self):
            if not self.closed:
                self.closed = True
                self.engine.checked_out -= 1

    class Engine:
        checked_out = 0

        def connect(self):
            if self.checked_out:
                raise DatabaseTimeout("database pool exhausted while extraction is running")
            self.checked_out += 1
            return Connection(self)

    class Session:
        def __init__(self, engine):
            self.engine = engine
            self.processing_connection = None
            self.row = SimpleNamespace(
                id="submission-1",
                source_kind="STRAVA_IMPORT",
                status="QUEUED",
                participant_id="participant-1",
            )

        def scalar(self, _query):
            return self.row

        def get(self, _model, _identifier):
            self.processing_connection = self.engine.connect()
            return self.row

        def commit(self):
            return None

        def close(self):
            if self.processing_connection is not None:
                self.processing_connection.close()
                self.processing_connection = None

    engine = Engine()
    monkeypatch.setattr("app.activity_import_worker.configured_engine", lambda: engine)
    monkeypatch.setattr(
        "app.activity_import_worker.session_factory", lambda connection: lambda: Session(engine)
    )
    worker = ActivityImportQueueWorker(settings=Settings())
    worker._resolve_one = lambda session, row, *, use_stored_payload: engine.connect().close()

    assert worker._process_one() is True
    assert engine.checked_out == 0
