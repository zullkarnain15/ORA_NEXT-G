"""Move Storm Aura V4 runtime assets into the dedicated V4 asset path."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0016_storm_aura_v4_asset_paths"
down_revision: Union[str, Sequence[str], None] = "0015_storm_aura_v4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET asset_ref = CASE aura_id
                WHEN 'storm-verdant-tempest' THEN 'auras/v4/storm-emerald-tempest.png'
                WHEN 'storm-inferno-tempest' THEN 'auras/v4/storm-astral-tempest.png'
                ELSE asset_ref
            END
            WHERE cosmetic_slot = 'STORM_AURA'
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET asset_ref = CASE aura_id
                WHEN 'storm-verdant-tempest' THEN 'auras/v2/storm-emerald-tempest.png'
                WHEN 'storm-inferno-tempest' THEN 'auras/v2/storm-astral-tempest.png'
                ELSE asset_ref
            END
            WHERE cosmetic_slot = 'STORM_AURA'
            """
        )
    )
