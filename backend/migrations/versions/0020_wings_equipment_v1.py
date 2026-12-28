"""Add Wings as an independent cosmetic equipment slot."""

from datetime import UTC, datetime
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import insert as pg_insert

revision: str = "0020_wings_equipment_v1"
down_revision: Union[str, Sequence[str], None] = "0019_ocr_activity_import_v1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "character_settings",
        sa.Column("wings_customized", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "character_settings",
        sa.Column("equipped_wings_id", sa.String(length=120), nullable=True),
    )
    op.create_foreign_key(
        "fk_character_settings_wings",
        "character_settings",
        "aura_catalog",
        ["equipped_wings_id"],
        ["aura_id"],
        ondelete="RESTRICT",
    )
    op.alter_column("character_settings", "wings_customized", server_default=None)

    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")
    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('PRIMARY_AURA', 'SECONDARY_AURA', 'HEAD_ACCESSORY', 'WINGS')",
    )

    now = datetime.now(UTC)
    rows = [
        {
            "aura_id": "guardian_wings",
            "aura_type": "wings",
            "aura_color": "default",
            "name": "Guardian Wings",
            "category": "WINGS",
            "rarity": "RARE",
            "description": "Animated Guardian Wings cosmetic.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": 1.0,
            "display_width": 1.0,
            "display_height": 1.0,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "render_layer": "behind-character",
            "asset_ref": "wings/v1/guardian-wings.png",
            "cosmetic_slot": "WINGS",
            "display_order": 10,
            "created_at": now,
            "updated_at": now,
        },
        {
            "aura_id": "emerald_elemental_wings",
            "aura_type": "wings",
            "aura_color": "default",
            "name": "Emerald Elemental Wings",
            "category": "WINGS",
            "rarity": "EPIC",
            "description": "Animated Emerald Elemental Wings cosmetic.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": 1.0,
            "display_width": 1.0,
            "display_height": 1.0,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "render_layer": "behind-character",
            "asset_ref": "wings/v1/emerald-elemental-wings.png",
            "cosmetic_slot": "WINGS",
            "display_order": 20,
            "created_at": now,
            "updated_at": now,
        },
        {
            "aura_id": "frost_elemental_wings",
            "aura_type": "wings",
            "aura_color": "default",
            "name": "Frost Elemental Wings",
            "category": "WINGS",
            "rarity": "EPIC",
            "description": "Animated Frost Elemental Wings cosmetic.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": 1.0,
            "display_width": 1.0,
            "display_height": 1.0,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "render_layer": "behind-character",
            "asset_ref": "wings/v1/frost-elemental-wings.png",
            "cosmetic_slot": "WINGS",
            "display_order": 30,
            "created_at": now,
            "updated_at": now,
        },
        {
            "aura_id": "divine_seraphim_wings",
            "aura_type": "wings",
            "aura_color": "default",
            "name": "Divine Seraphim Wings",
            "category": "WINGS",
            "rarity": "LEGENDARY",
            "description": "Animated Divine Seraphim Wings cosmetic.",
            "active": True,
            "auto_equip_priority": 0,
            "unlock_condition": "MINIMUM_LEVEL",
            "required_level": None,
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": 1.0,
            "display_width": 1.0,
            "display_height": 1.0,
            "opacity": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "render_layer": "behind-character",
            "asset_ref": "wings/v1/divine-seraphim-wings.png",
            "cosmetic_slot": "WINGS",
            "display_order": 40,
            "created_at": now,
            "updated_at": now,
        },
    ]
    connection = op.get_bind()
    catalog = sa.table(
        "aura_catalog",
        *[sa.column(key) for key in rows[0]],
    )
    for row in rows:
        connection.execute(
            pg_insert(catalog).values(**row).on_conflict_do_nothing(index_elements=["aura_id"])
        )


def downgrade() -> None:
    connection = op.get_bind()
    connection.execute(
        sa.text(
            "UPDATE character_settings "
            "SET equipped_wings_id = NULL, wings_customized = FALSE "
            "WHERE equipped_wings_id IS NOT NULL OR wings_customized = TRUE"
        )
    )
    connection.execute(sa.text("DELETE FROM aura_catalog WHERE cosmetic_slot = 'WINGS'"))
    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")
    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('PRIMARY_AURA', 'SECONDARY_AURA', 'HEAD_ACCESSORY')",
    )
    op.drop_constraint("fk_character_settings_wings", "character_settings", type_="foreignkey")
    op.drop_column("character_settings", "equipped_wings_id")
    op.drop_column("character_settings", "wings_customized")
