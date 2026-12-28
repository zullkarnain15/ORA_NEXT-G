"""Add OCR screenshot activity import lifecycle and storage metadata."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0019_ocr_activity_import_v1"
down_revision: Union[str, Sequence[str], None] = "0018_title_system_v1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    columns = (
        ("source_kind", sa.String(length=24), "STRAVA_LINK"),
        ("screenshot_path", sa.String(length=500), None),
        ("screenshot_sha256", sa.String(length=64), None),
        ("screenshot_media_type", sa.String(length=80), None),
        ("screenshot_size_bytes", sa.Integer(), None),
        ("processing_status", sa.String(length=24), None),
        ("validation_status", sa.String(length=24), None),
        ("approval_status", sa.String(length=24), None),
        ("raw_ocr_text", sa.Text(), None),
        ("raw_ocr_result", sa.JSON(), None),
        ("extracted_data", sa.JSON(), None),
        ("confidence", sa.JSON(), None),
        ("validation_reasons", sa.JSON(), None),
        ("confirmed_at", sa.DateTime(timezone=True), None),
        ("approval_reason", sa.String(length=500), None),
        ("bulk_operation_id", sa.String(length=80), None),
    )
    for name, column_type, default in columns:
        op.add_column(
            "activity_import_submissions",
            sa.Column(name, column_type, nullable=True),
        )
        if default is not None:
            op.execute(
                sa.text(
                    "UPDATE activity_import_submissions SET source_kind = :value "
                    "WHERE source_kind IS NULL"
                ).bindparams(value=default)
            )
    op.alter_column("activity_import_submissions", "source_kind", nullable=False)
    op.create_index(
        "ix_activity_import_submissions_ocr_queue",
        "activity_import_submissions",
        ["source_kind", "processing_status", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_activity_import_submissions_ocr_quota",
        "activity_import_submissions",
        ["participant_id", "source_kind", "confirmed_at", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_activity_import_submissions_ocr_quota", table_name="activity_import_submissions")
    op.drop_index("ix_activity_import_submissions_ocr_queue", table_name="activity_import_submissions")
    for name in (
        "bulk_operation_id",
        "approval_reason",
        "confirmed_at",
        "validation_reasons",
        "confidence",
        "extracted_data",
        "raw_ocr_result",
        "raw_ocr_text",
        "approval_status",
        "validation_status",
        "processing_status",
        "screenshot_size_bytes",
        "screenshot_media_type",
        "screenshot_sha256",
        "screenshot_path",
        "source_kind",
    ):
        op.drop_column("activity_import_submissions", name)
