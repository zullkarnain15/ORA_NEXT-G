import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = "0024_season_management"
down_revision = "0023_strava_account_verification"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "seasons",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("season_number", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="DRAFT", nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_by", sa.String(length=120), nullable=True),
        sa.Column("total_participants", sa.Integer(), server_default="0", nullable=False),
        sa.Column("total_distance_km", sa.Numeric(14, 3), server_default="0", nullable=False),
        sa.Column("total_xp", sa.Integer(), server_default="0", nullable=False),
        sa.Column("individual_ranking", sa.JSON(), nullable=True),
        sa.Column("guild_ranking", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("end_date >= start_date", name="ck_seasons_date_order"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("season_number", name="uq_seasons_number"),
    )
    op.create_index(
        "ix_seasons_status_period", "seasons", ["status", "start_date", "end_date"]
    )
    op.create_index(
        "uq_seasons_active",
        "seasons",
        ["status"],
        unique=True,
        postgresql_where=sa.text("status = 'ACTIVE'"),
    )
    op.create_table(
        "season_participant_stats",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "season_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("seasons.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "participant_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("participants.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("season_xp", sa.Integer(), server_default="0", nullable=False),
        sa.Column("season_distance_km", sa.Numeric(14, 3), server_default="0", nullable=False),
        sa.Column("season_activity_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "season_id", "participant_id", name="uq_season_participant_stats_identity"
        ),
    )
    op.create_index(
        "ix_season_participant_stats_season_xp",
        "season_participant_stats",
        ["season_id", "season_xp"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_season_participant_stats_season_xp", table_name="season_participant_stats"
    )
    op.drop_table("season_participant_stats")
    op.drop_index("uq_seasons_active", table_name="seasons")
    op.drop_index("ix_seasons_status_period", table_name="seasons")
    op.drop_table("seasons")
