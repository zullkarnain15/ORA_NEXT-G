"""Add static title catalog, ownership and active title state."""

from datetime import UTC, datetime
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0018_title_system_v1"
down_revision: Union[str, Sequence[str], None] = "0017_cosmetic_equipment_slots"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


STARTER_TITLES = (
    ("trail-adventurer", "Trail Adventurer", "classic", "TEXT", "COMMON", None, "#EABF98", 1, "LEVEL", {"minimum_level": 1}),
    ("road-warrior", "Road Warrior", "classic", "TEXT", "UNCOMMON", None, "#E2E8F0", 2, "LEVEL", {"minimum_level": 5}),
    ("century-runner", "Century Runner", "classic", "NAMEPLATE", "RARE", "nameplates/classic/gold.png", "#FFD700", 3, "LEVEL", {"minimum_level": 10}),
    ("emerald-guardian", "Emerald Guardian", "royal", "NAMEPLATE", "EPIC", "nameplates/royal/emerald.png", "#6EE7B7", 4, "LEVEL", {"minimum_level": 15}),
    ("imperial-champion", "Imperial Champion", "royal", "NAMEPLATE", "LEGENDARY", "nameplates/royal/imperial-gold.png", "#FCD34D", 5, "LEVEL", {"minimum_level": 25}),
    ("astral-sovereign", "Astral Sovereign", "royal", "NAMEPLATE", "MYTHIC", "nameplates/royal/amethyst.png", "#E9D5FF", 6, "MANUAL_GRANT", {}),
    ("inferno-walker", "Inferno Walker", "elemental", "NAMEPLATE", "EPIC", "nameplates/elemental/inferno.png", "#FFB74D", 7, "QUEST_REWARD", {}),
    ("frost-guardian", "Frost Guardian", "elemental", "TEXT", "RARE", None, "#67E8F9", 8, "QUEST_REWARD", {}),
    ("thunder-lord", "Thunder Lord", "elemental", "TEXT", "LEGENDARY", None, "#D8B4FE", 9, "MANUAL_GRANT", {}),
)


def upgrade() -> None:
    op.create_table(
        "title_catalog",
        sa.Column("title_id", sa.String(length=120), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("family", sa.String(length=32), nullable=False),
        sa.Column("display_type", sa.String(length=24), nullable=False),
        sa.Column("rarity", sa.String(length=32), nullable=False),
        sa.Column("nameplate_asset_ref", sa.String(length=240), nullable=True),
        sa.Column("nameplate_text_safe_area", sa.JSON(), nullable=True),
        sa.Column("text_color", sa.String(length=32), nullable=True),
        sa.Column("text_gradient", sa.JSON(), nullable=True),
        sa.Column("text_outline", sa.JSON(), nullable=True),
        sa.Column("glow_config", sa.JSON(), nullable=True),
        sa.Column("ornament", sa.String(length=120), nullable=True),
        sa.Column("unlock_method", sa.String(length=32), nullable=False, server_default="LEVEL"),
        sa.Column("unlock_config", sa.JSON(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("title_id"),
    )
    op.create_table(
        "title_ownerships",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("participant_id", sa.UUID(), nullable=False),
        sa.Column("title_id", sa.String(length=120), nullable=False),
        sa.Column("unlocked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("unlock_source", sa.String(length=32), nullable=False, server_default="LEVEL"),
        sa.Column("reward_reference", sa.String(length=200), nullable=True),
        sa.ForeignKeyConstraint(["participant_id"], ["participants.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["title_id"], ["title_catalog.title_id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("participant_id", "title_id", name="uq_title_ownership"),
    )
    op.create_index("ix_title_ownership_participant", "title_ownerships", ["participant_id"])
    op.create_table(
        "participant_title_settings",
        sa.Column("participant_id", sa.UUID(), nullable=False),
        sa.Column("active_title_id", sa.String(length=120), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["active_title_id"], ["title_catalog.title_id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["participant_id"], ["participants.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("participant_id"),
    )
    op.add_column(
        "quests",
        sa.Column(
            "reward_title_id",
            sa.String(length=120),
            sa.ForeignKey("title_catalog.title_id", ondelete="RESTRICT"),
            nullable=True,
        ),
    )
    now = datetime.now(UTC)
    title_table = sa.table(
        "title_catalog",
        sa.column("title_id", sa.String),
        sa.column("name", sa.String),
        sa.column("description", sa.Text),
        sa.column("family", sa.String),
        sa.column("display_type", sa.String),
        sa.column("rarity", sa.String),
        sa.column("nameplate_asset_ref", sa.String),
        sa.column("nameplate_text_safe_area", sa.JSON),
        sa.column("text_color", sa.String),
        sa.column("text_gradient", sa.JSON),
        sa.column("text_outline", sa.JSON),
        sa.column("glow_config", sa.JSON),
        sa.column("ornament", sa.String),
        sa.column("unlock_method", sa.String),
        sa.column("unlock_config", sa.JSON),
        sa.column("enabled", sa.Boolean),
        sa.column("sort_order", sa.Integer),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    op.bulk_insert(
        title_table,
        [
            {
                "title_id": title_id,
                "name": name,
                "description": f"{family.title()} identity title",
                "family": family,
                "display_type": display_type,
                "rarity": rarity,
                "nameplate_asset_ref": asset_ref,
                "nameplate_text_safe_area": (
                    {"x": 106, "y": 56, "width": 556, "height": 48}
                    if family == "classic"
                    else {"x": 198, "y": 58, "width": 372, "height": 44}
                    if family == "royal"
                    else {"x": 146, "y": 58, "width": 476, "height": 44}
                ) if asset_ref else None,
                "text_color": color,
                "text_gradient": None,
                "text_outline": {"color": "#151019", "width": 1},
                "glow_config": {"enabled": False, "color": color},
                "ornament": None,
                "unlock_method": method,
                "unlock_config": config,
                "enabled": True,
                "sort_order": order,
                "created_at": now,
                "updated_at": now,
            }
            for title_id, name, family, display_type, rarity, asset_ref, color, order, method, config in STARTER_TITLES
        ],
    )


def downgrade() -> None:
    op.drop_column("quests", "reward_title_id")
    op.drop_table("participant_title_settings")
    op.drop_index("ix_title_ownership_participant", table_name="title_ownerships")
    op.drop_table("title_ownerships")
    op.drop_table("title_catalog")
