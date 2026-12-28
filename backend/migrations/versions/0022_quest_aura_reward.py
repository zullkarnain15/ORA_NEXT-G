"""Add an optional cosmetic reward to quests."""

from alembic import op
import sqlalchemy as sa

revision = "0022_quest_aura_reward"
down_revision = "0021_wardrobe_gm"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("quests", sa.Column("reward_aura_id", sa.String(length=120), nullable=True))
    op.create_foreign_key("fk_quests_reward_aura", "quests", "aura_catalog", ["reward_aura_id"], ["aura_id"], ondelete="RESTRICT")


def downgrade():
    op.drop_constraint("fk_quests_reward_aura", "quests", type_="foreignkey")
    op.drop_column("quests", "reward_aura_id")
