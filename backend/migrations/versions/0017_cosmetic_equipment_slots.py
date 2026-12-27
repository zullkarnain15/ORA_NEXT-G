"""Normalize participant cosmetics into three equipment slots."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0017_cosmetic_equipment_slots"
down_revision: Union[str, Sequence[str], None] = "0016_storm_aura_v4_asset_paths"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")

    # Reclassify existing catalog rows in place. IDs, ownership and unlock
    # settings remain untouched; slot is the only grouping that changes.
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET cosmetic_slot = CASE
                WHEN aura_type IN ('orbit', 'sparkle') THEN 'SECONDARY_AURA'
                WHEN aura_type IN ('halo', 'crown') THEN 'HEAD_ACCESSORY'
                ELSE 'PRIMARY_AURA'
            END
            """
        )
    )

    # Legacy body fields could contain an Orbit/Sparkle. Promote that value to
    # the secondary slot only when it is empty; an explicit secondary value is
    # deterministic precedence in a conflict. This never deletes ownership.
    op.execute(
        sa.text(
            """
            UPDATE character_settings
            SET equipped_secondary_aura_type = equipped_aura_type,
                equipped_secondary_aura_color = equipped_aura_color
            WHERE equipped_aura_type IN ('orbit', 'sparkle')
              AND equipped_secondary_aura_type IS NULL
            """
        )
    )
    op.execute(
        sa.text(
            """
            UPDATE character_settings
            SET equipped_aura_type = NULL,
                equipped_aura_color = NULL
            WHERE equipped_aura_type IN ('orbit', 'sparkle')
            """
        )
    )

    # If a legacy participant had both a body aura and a storm aura, the
    # existing body primary wins. The storm remains owned and can be selected
    # again from the new PRIMARY_AURA selector.
    op.execute(
        sa.text(
            """
            UPDATE character_settings
            SET storm_aura_customized = FALSE,
                equipped_storm_aura_id = NULL
            WHERE equipped_aura_type IS NOT NULL
              AND equipped_storm_aura_id IS NOT NULL
            """
        )
    )

    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('PRIMARY_AURA', 'SECONDARY_AURA', 'HEAD_ACCESSORY')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_aura_cosmetic_slot_v1", "aura_catalog", type_="check")
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET cosmetic_slot = CASE
                WHEN aura_type IN ('halo', 'crown') THEN 'HEAD_EFFECT'
                WHEN aura_type = 'storm' THEN 'STORM_AURA'
                ELSE 'BODY_AURA'
            END
            """
        )
    )
    op.create_check_constraint(
        "ck_aura_cosmetic_slot_v1",
        "aura_catalog",
        "cosmetic_slot IN ('BODY_AURA', 'HEAD_EFFECT', 'STORM_AURA')",
    )
