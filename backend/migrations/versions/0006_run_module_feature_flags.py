"""Seed the Run module feature flags without replacing existing configuration."""

from typing import Sequence, Union
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0006_run_module_feature_flags"
down_revision: Union[str, Sequence[str], None] = "0005_strava_activity_import"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


FEATURE_FLAGS = (
    ("LIVE_RUN_ENABLED", "true", "Live Run participant card."),
    ("ACTIVITY_IMPORT_ENABLED", "true", "Strava Activity Import participant card."),
    ("ATTENDANCE_ENABLED", "true", "Attendance participant card."),
    ("ACTIVITY_HISTORY_ENABLED", "true", "Activity History participant card."),
    ("OCR_SUBMISSION_ENABLED", "false", "Reserved for a future OCR submission feature."),
)


def upgrade() -> None:
    bind = op.get_bind()
    for key, value, description in FEATURE_FLAGS:
        latest_version = bind.execute(
            sa.text(
                "SELECT COALESCE(MAX(version), 0) FROM configurations "
                "WHERE config_key = :key"
            ),
            {"key": key},
        ).scalar_one()
        active = bind.execute(
            sa.text(
                "SELECT 1 FROM configurations "
                "WHERE config_key = :key AND active = true LIMIT 1"
            ),
            {"key": key},
        ).scalar_one_or_none()
        if active is None:
            bind.execute(
                sa.text(
                    "INSERT INTO configurations "
                    "(id, config_key, config_value, data_type, description, version, active) "
                    "VALUES (:id, :key, :value, 'boolean', :description, :version, true)"
                ),
                {
                    "id": uuid4(),
                    "key": key,
                    "value": value,
                    "description": description,
                    "version": int(latest_version) + 1,
                },
            )


def downgrade() -> None:
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "DELETE FROM configurations "
            "WHERE config_key IN :keys AND description IN :descriptions"
        ).bindparams(
            sa.bindparam("keys", expanding=True),
            sa.bindparam("descriptions", expanding=True),
        ),
        {
            "keys": [item[0] for item in FEATURE_FLAGS],
            "descriptions": [item[2] for item in FEATURE_FLAGS],
        },
    )
