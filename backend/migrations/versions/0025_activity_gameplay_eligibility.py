import sqlalchemy as sa
from alembic import op


revision = "0025_activity_eligibility"
down_revision = "0024_season_management"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "activities",
        sa.Column("gameplay_eligible", sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    op.alter_column("activities", "gameplay_eligible", server_default=None)


def downgrade() -> None:
    op.drop_column("activities", "gameplay_eligible")
