"""Add database-backed Verdant and Inferno Tempest storm cosmetics."""

from datetime import UTC, datetime
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0013_storm_aura_v1"
down_revision: Union[str, Sequence[str], None] = "0012_head_crown_v2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")
    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('BODY_AURA', 'HEAD_EFFECT', 'STORM_AURA')",
    )
    op.add_column(
        "character_settings",
        sa.Column(
            "storm_aura_customized",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "character_settings",
        sa.Column("equipped_storm_aura_id", sa.String(length=120), nullable=True),
    )
    op.create_foreign_key(
        "fk_character_settings_storm_aura",
        "character_settings",
        "aura_catalog",
        ["equipped_storm_aura_id"],
        ["aura_id"],
        ondelete="RESTRICT",
    )
    op.alter_column("character_settings", "storm_aura_customized", server_default=None)

    now = datetime.now(UTC)
    rows = [
        {
            "aura_id": "storm-verdant-tempest",
            "aura_type": "storm",
            "aura_color": "green",
            "name": "Verdant Tempest",
            "category": "STORM_AURA",
            "rarity": "MYTHIC",
            "description": "Cyan lightning woven through a wide field of verdant energy particles.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": 1.50,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "render_layer": "behind-character",
            "asset_ref": "auras/v2/storm-verdant-tempest.png",
            "cosmetic_slot": "STORM_AURA",
            "display_order": 10,
            "created_at": now,
            "updated_at": now,
        },
        {
            "aura_id": "storm-inferno-tempest",
            "aura_type": "storm",
            "aura_color": "orange",
            "name": "Inferno Tempest",
            "category": "STORM_AURA",
            "rarity": "MYTHIC",
            "description": "Cyan lightning woven through a wide field of infernal orange particles.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": 1.50,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "render_layer": "behind-character",
            "asset_ref": "auras/v2/storm-inferno-tempest.png",
            "cosmetic_slot": "STORM_AURA",
            "display_order": 20,
            "created_at": now,
            "updated_at": now,
        },
    ]
    op.bulk_insert(sa.table("aura_catalog", *[sa.column(key) for key in rows[0]]), rows)


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM aura_catalog WHERE cosmetic_slot = 'STORM_AURA'"))
    op.drop_constraint(
        "fk_character_settings_storm_aura", "character_settings", type_="foreignkey"
    )
    op.drop_column("character_settings", "equipped_storm_aura_id")
    op.drop_column("character_settings", "storm_aura_customized")
    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")
    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('BODY_AURA', 'HEAD_EFFECT')",
    )
