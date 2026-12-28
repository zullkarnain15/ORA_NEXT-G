"""Add explicitly provisioned wardrobe GM access."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0021_wardrobe_gm"
down_revision = "0020_wings_equipment_v1"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "wardrobe_gms",
        sa.Column("participant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("participants.id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade():
    op.drop_table("wardrobe_gms")
