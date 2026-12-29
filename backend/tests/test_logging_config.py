import logging

from app.logging_config import RequestIdFilter


def test_request_id_filter_adds_default_for_background_records():
    record = logging.LogRecord("test", logging.WARNING, __file__, 1, "message", (), None)

    assert RequestIdFilter().filter(record) is True
    assert record.request_id == "-"
