"""Add database-driven Halo and Inferno Crown head effects."""

from datetime import UTC, datetime
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010_head_effect_cosmetics_v1"
down_revision: Union[str, Sequence[str], None] = "0009_global_aura_management_v1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "aura_catalog",
        sa.Column(
            "cosmetic_slot",
            sa.String(length=32),
            nullable=False,
            server_default="BODY_AURA",
        ),
    )
    op.add_column(
        "aura_catalog",
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
    )
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET cosmetic_slot = 'BODY_AURA',
                display_order = CASE aura_type
                    WHEN 'flame' THEN 10
                    WHEN 'power' THEN 20
                    WHEN 'shield' THEN 30
                    WHEN 'orbit' THEN 40
                    WHEN 'sparkle' THEN 50
                    ELSE 100
                END
            """
        )
    )
    op.alter_column("aura_catalog", "cosmetic_slot", server_default=None)
    op.alter_column("aura_catalog", "display_order", server_default=None)
    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('BODY_AURA', 'HEAD_EFFECT')",
    )
    op.add_column(
        "character_settings",
        sa.Column(
            "head_effect_customized",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "character_settings",
        sa.Column("equipped_head_effect_id", sa.String(length=120), nullable=True),
    )
    op.create_foreign_key(
        "fk_character_settings_head_effect",
        "character_settings",
        "aura_catalog",
        ["equipped_head_effect_id"],
        ["aura_id"],
        ondelete="RESTRICT",
    )
    op.alter_column("character_settings", "head_effect_customized", server_default=None)

    now = datetime.now(UTC)
    rows = [
        {
            "aura_id": "halo-blue",
            "aura_type": "halo",
            "aura_color": "blue",
            "name": "Celestial Blue Halo",
            "category": "HALO",
            "rarity": "RARE",
            "description": "A floating celestial halo above the character.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 12,
            "animation_loop": True,
            "display_scale": 0.45,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": -60.0,
            "render_layer": "above-character",
            "asset_ref": "head-effects/halo-blue.png",
            "cosmetic_slot": "HEAD_EFFECT",
            "display_order": 10,
            "created_at": now,
            "updated_at": now,
        },
        {
            "aura_id": "halo-gold",
            "aura_type": "halo",
            "aura_color": "gold",
            "name": "Divine Gold Halo",
            "category": "HALO",
            "rarity": "EPIC",
            "description": "A radiant gold halo above the character.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 12,
            "animation_loop": True,
            "display_scale": 0.45,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": -60.0,
            "render_layer": "above-character",
            "asset_ref": "head-effects/halo-gold.png",
            "cosmetic_slot": "HEAD_EFFECT",
            "display_order": 20,
            "created_at": now,
            "updated_at": now,
        },
        {
            "aura_id": "crown-inferno",
            "aura_type": "crown",
            "aura_color": "gold",
            "name": "Inferno Crown",
            "category": "CROWN",
            "rarity": "LEGENDARY",
            "description": "A living golden flame crown worn above the head.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 12,
            "animation_loop": True,
            "display_scale": 0.42,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": -58.0,
            "render_layer": "above-character",
            "asset_ref": "head-effects/crown-inferno.png",
            "cosmetic_slot": "HEAD_EFFECT",
            "display_order": 30,
            "created_at": now,
            "updated_at": now,
        },
    ]
    op.bulk_insert(
        sa.table("aura_catalog", *[sa.column(key) for key in rows[0]]),
        rows,
    )


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM aura_catalog WHERE cosmetic_slot = 'HEAD_EFFECT'"))
    op.drop_constraint(
        "fk_character_settings_head_effect", "character_settings", type_="foreignkey"
    )
    op.drop_column("character_settings", "equipped_head_effect_id")
    op.drop_column("character_settings", "head_effect_customized")
    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")
    op.drop_column("aura_catalog", "display_order")
    op.drop_column("aura_catalog", "cosmetic_slot")
