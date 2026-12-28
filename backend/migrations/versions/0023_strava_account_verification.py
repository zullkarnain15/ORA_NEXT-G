from datetime import UTC, datetime
from uuid import uuid4

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = "0023_strava_account_verification"
down_revision = "0022_quest_aura_reward"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_activity_import_submission_participant_created",
        "activity_import_submissions",
        ["participant_id", "created_at"],
    )
    op.create_index(
        "ix_activity_import_submission_participant_url",
        "activity_import_submissions",
        ["participant_id", "source_url"],
    )
    op.create_table(
        "strava_account_verifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "participant_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("participants.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("athlete_id", sa.String(length=80), nullable=False),
        sa.Column("athlete_name", sa.String(length=160), nullable=True),
        sa.Column("activity_id", sa.String(length=160), nullable=True),
        sa.Column("source_url", sa.String(length=500), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="PENDING"),
        sa.Column("rejection_reason", sa.String(length=500), nullable=True),
        sa.Column("reviewed_by", sa.String(length=120), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_strava_verification_participant_status",
        "strava_account_verifications",
        ["participant_id", "status"],
    )
    op.create_index(
        "ix_strava_verification_athlete_status",
        "strava_account_verifications",
        ["athlete_id", "status"],
    )
    op.create_index(
        "uq_strava_verification_pending_participant",
        "strava_account_verifications",
        ["participant_id"],
        unique=True,
        postgresql_where=sa.text("status = 'PENDING'"),
    )

    op.drop_constraint("uq_strava_mapping_athlete", "strava_athlete_mappings", type_="unique")
    op.drop_constraint("uq_strava_mapping_participant", "strava_athlete_mappings", type_="unique")
    op.create_index(
        "uq_strava_mapping_athlete_active",
        "strava_athlete_mappings",
        ["athlete_id"],
        unique=True,
        postgresql_where=sa.text("active IS TRUE"),
    )
    op.create_index(
        "uq_strava_mapping_participant_active",
        "strava_athlete_mappings",
        ["participant_id"],
        unique=True,
        postgresql_where=sa.text("active IS TRUE"),
    )

    connection = op.get_bind()
    mappings = connection.execute(
        sa.text(
            "SELECT m.participant_id, m.athlete_id, a.athlete_name "
            "FROM strava_athlete_mappings m "
            "LEFT JOIN strava_athletes a ON a.athlete_id = m.athlete_id "
            "WHERE m.active IS TRUE"
        )
    ).mappings()
    now = datetime.now(UTC)
    for mapping in mappings:
        connection.execute(
            sa.text(
                "INSERT INTO strava_account_verifications "
                "(id, participant_id, athlete_id, athlete_name, status, reviewed_by, reviewed_at, created_at, updated_at) "
                "VALUES (:id, :participant_id, :athlete_id, :athlete_name, 'VERIFIED', 'EXISTING_MAPPING', :reviewed_at, :created_at, :updated_at)"
            ),
            {
                "id": uuid4(),
                "participant_id": mapping["participant_id"],
                "athlete_id": mapping["athlete_id"],
                "athlete_name": mapping["athlete_name"],
                "reviewed_at": now,
                "created_at": now,
                "updated_at": now,
            },
        )

    live_run_value = connection.execute(
        sa.text(
            "SELECT config_value FROM configurations "
            "WHERE config_key = 'LIVE_RUN_ENABLED' AND active IS TRUE "
            "ORDER BY version DESC LIMIT 1"
        )
    ).scalar_one_or_none()
    if str(live_run_value or "").strip().lower() in {"1", "true", "yes", "on", "enabled"}:
        latest_version = connection.execute(
            sa.text(
                "SELECT COALESCE(MAX(version), 0) FROM configurations "
                "WHERE config_key = 'LIVE_RUN_ENABLED'"
            )
        ).scalar_one()
        connection.execute(
            sa.text(
                "INSERT INTO configurations "
                "(id, config_key, config_value, data_type, description, version, active) "
                "VALUES (:id, 'LIVE_RUN_ENABLED', 'false', 'boolean', :description, :version, true)"
            ),
            {
                "id": uuid4(),
                "description": "Live Run disabled while Strava Link Import is the active activity source.",
                "version": int(latest_version) + 1,
            },
        )


def downgrade() -> None:
    op.drop_index("uq_strava_mapping_participant_active", table_name="strava_athlete_mappings")
    op.drop_index("uq_strava_mapping_athlete_active", table_name="strava_athlete_mappings")
    op.create_unique_constraint(
        "uq_strava_mapping_participant", "strava_athlete_mappings", ["participant_id"]
    )
    op.create_unique_constraint("uq_strava_mapping_athlete", "strava_athlete_mappings", ["athlete_id"])
    op.drop_index(
        "uq_strava_verification_pending_participant",
        table_name="strava_account_verifications",
    )
    op.drop_index(
        "ix_strava_verification_athlete_status",
        table_name="strava_account_verifications",
    )
    op.drop_index(
        "ix_strava_verification_participant_status",
        table_name="strava_account_verifications",
    )
    op.drop_table("strava_account_verifications")
    op.drop_index(
        "ix_activity_import_submission_participant_url",
        table_name="activity_import_submissions",
    )
    op.drop_index(
        "ix_activity_import_submission_participant_created",
        table_name="activity_import_submissions",
    )
