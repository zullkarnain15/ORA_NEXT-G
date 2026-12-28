import asyncio

from sqlalchemy.exc import TimeoutError as DatabaseTimeout

from app.activity_import_worker import ActivityImportQueueWorker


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
