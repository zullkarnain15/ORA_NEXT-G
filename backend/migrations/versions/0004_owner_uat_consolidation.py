"""add quest archive and durable Strava athlete directory"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004_owner_uat_consolidation"
down_revision: Union[str, Sequence[str], None] = "0003_admin_account_lifecycle"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "quests",
        sa.Column("archived", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("activities", sa.Column("source_athlete_id", sa.String(length=80), nullable=True))
    op.create_table(
        "strava_athletes",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("athlete_id", sa.String(length=80), nullable=False),
        sa.Column("athlete_name", sa.String(length=160), nullable=True),
        sa.Column("discovered_activity_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("athlete_id", name="uq_strava_athlete_directory_id"),
    )
    op.create_table(
        "strava_pending_activities",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("activity_id", sa.String(length=160), nullable=False),
        sa.Column("athlete_id", sa.String(length=80), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="PENDING_MAPPING"),
        sa.Column("failure_reason", sa.String(length=500), nullable=True),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("activity_id", name="uq_strava_pending_activity_id"),
    )


def downgrade() -> None:
    op.drop_table("strava_pending_activities")
    op.drop_table("strava_athletes")
    op.drop_column("activities", "source_athlete_id")
    op.drop_column("quests", "archived")
