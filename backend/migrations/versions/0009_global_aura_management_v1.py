"""Add the centralized database-driven aura catalog and ownership ledger."""

from datetime import UTC, datetime
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009_global_aura_management_v1"
down_revision: Union[str, Sequence[str], None] = "0008_animated_aura_system_v2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _defaults(aura_type: str, aura_color: str) -> dict:
    names = {
        "shield-blue": "Tidal Aegis",
        "shield-green": "Verdant Aegis",
        "shield-red": "Inferno Aegis",
        "shield-gold": "Divine Aegis",
    }
    category = {
        "flame": "ELEMENTAL",
        "power": "ELEMENTAL",
        "shield": "CIRCLE_SHIELD",
        "orbit": "ORBIT",
        "sparkle": "SPARKLE",
    }[aura_type]
    priority_by_id = {
        "sparkle-blue": 1,
        "power-green": 10,
        "flame-red": 25,
        "flame-gold": 50,
        "sparkle-gold": 50,
    }
    required_level = {
        "sparkle-blue": 1,
        "power-green": 10,
        "flame-red": 25,
        "flame-gold": 50,
        "sparkle-gold": 50,
    }.get(f"{aura_type}-{aura_color}")
    asset_ref = (
        f"auras/v2/circle-shield-{aura_color}.png"
        if aura_type == "shield"
        else f"auras/v2/aura-{aura_type}-atlas.png"
    )
    return {
        "aura_id": f"{aura_type}-{aura_color}",
        "aura_type": aura_type,
        "aura_color": aura_color,
        "name": names.get(f"{aura_type}-{aura_color}", f"{aura_color.title()} {aura_type.title()}"),
        "category": category,
        "rarity": "LEGENDARY" if aura_type == "shield" and aura_color == "gold" else "STANDARD",
        "description": "Centralized ORA aura cosmetic.",
        "active": True,
        "auto_equip_priority": priority_by_id.get(f"{aura_type}-{aura_color}", 0),
        "unlock_condition": "MINIMUM_LEVEL",
        "required_level": required_level,
        "animation_fps": 12,
        "animation_loop": True,
        "display_scale": 1.0,
        "opacity": 1.0,
        "offset_x": 0.0,
        "offset_y": 0.0,
        "render_layer": "above-character"
        if aura_type in {"orbit", "sparkle"}
        else "behind-character",
        "asset_ref": asset_ref,
    }


def upgrade() -> None:
    op.create_table(
        "aura_catalog",
        sa.Column("aura_id", sa.String(length=120), nullable=False),
        sa.Column("aura_type", sa.String(length=24), nullable=False),
        sa.Column("aura_color", sa.String(length=24), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("category", sa.String(length=48), nullable=False),
        sa.Column("rarity", sa.String(length=32), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("auto_equip_priority", sa.Integer(), nullable=False),
        sa.Column("unlock_condition", sa.String(length=32), nullable=False),
        sa.Column("required_level", sa.Integer(), nullable=True),
        sa.Column("animation_fps", sa.Integer(), nullable=False),
        sa.Column("animation_loop", sa.Boolean(), nullable=False),
        sa.Column("display_scale", sa.Numeric(5, 2), nullable=False),
        sa.Column("opacity", sa.Numeric(4, 3), nullable=False),
        sa.Column("offset_x", sa.Numeric(8, 2), nullable=False),
        sa.Column("offset_y", sa.Numeric(8, 2), nullable=False),
        sa.Column("render_layer", sa.String(length=32), nullable=False),
        sa.Column("asset_ref", sa.String(length=240), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("aura_id"),
        sa.CheckConstraint(
            "unlock_condition = 'MINIMUM_LEVEL'", name="ck_aura_unlock_condition_v1"
        ),
        sa.CheckConstraint(
            "required_level IS NULL OR required_level >= 1", name="ck_aura_required_level"
        ),
        sa.CheckConstraint(
            "animation_fps >= 1 AND animation_fps <= 60", name="ck_aura_animation_fps"
        ),
        sa.CheckConstraint("display_scale > 0", name="ck_aura_display_scale"),
        sa.CheckConstraint("opacity >= 0 AND opacity <= 1", name="ck_aura_opacity"),
        sa.CheckConstraint(
            "render_layer IN ('behind-character', 'above-character')", name="ck_aura_render_layer"
        ),
    )
    op.create_index("ix_aura_catalog_active", "aura_catalog", ["active"])
    op.create_index("ix_aura_catalog_category", "aura_catalog", ["category"])
    op.create_table(
        "aura_ownerships",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("participant_id", sa.UUID(), nullable=False),
        sa.Column("aura_id", sa.String(length=120), nullable=False),
        sa.Column("unlocked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.ForeignKeyConstraint(["participant_id"], ["participants.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["aura_id"], ["aura_catalog.aura_id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("participant_id", "aura_id", name="uq_aura_ownership"),
    )
    op.create_index("ix_aura_ownership_participant", "aura_ownerships", ["participant_id"])
    now = datetime.now(UTC)
    rows = [
        _defaults(aura_type, aura_color) | {"created_at": now, "updated_at": now}
        for aura_type in ("flame", "power", "shield", "orbit", "sparkle")
        for aura_color in ("blue", "green", "red", "gold")
    ]
    op.bulk_insert(sa.table("aura_catalog", *[sa.column(key) for key in rows[0]]), rows)


def downgrade() -> None:
    op.drop_index("ix_aura_ownership_participant", table_name="aura_ownerships")
    op.drop_table("aura_ownerships")
    op.drop_index("ix_aura_catalog_category", table_name="aura_catalog")
    op.drop_index("ix_aura_catalog_active", table_name="aura_catalog")
    op.drop_table("aura_catalog")
