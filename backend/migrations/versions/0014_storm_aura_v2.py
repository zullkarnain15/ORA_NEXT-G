"""Replace Storm Aura visuals and metadata with the V2 designs."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014_storm_aura_v2"
down_revision: Union[str, Sequence[str], None] = "0013_storm_aura_v1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Update the two existing rows in place. Ownership, equipped references,
    # active state, and unlock thresholds are intentionally untouched.
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET name = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'Emerald Tempest'
                    WHEN 'storm-inferno-tempest' THEN 'Astral Tempest'
                END,
                description = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'Fine emerald and cyan dust with micro lightning and long gold branches.'
                    WHEN 'storm-inferno-tempest' THEN 'Fine violet, magenta and cyan dust with micro lightning and long gold branches.'
                END,
                display_scale = 1.10,
                asset_ref = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'auras/v2/storm-emerald-tempest.png'
                    WHEN 'storm-inferno-tempest' THEN 'auras/v2/storm-astral-tempest.png'
                END
            WHERE aura_id IN ('storm-verdant-tempest', 'storm-inferno-tempest')
              AND cosmetic_slot = 'STORM_AURA'
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET name = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'Verdant Tempest'
                    WHEN 'storm-inferno-tempest' THEN 'Inferno Tempest'
                END,
                description = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'Cyan lightning woven through a wide field of verdant energy particles.'
                    WHEN 'storm-inferno-tempest' THEN 'Cyan lightning woven through a wide field of infernal orange particles.'
                END,
                display_scale = 1.50,
                asset_ref = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'auras/v2/storm-verdant-tempest.png'
                    WHEN 'storm-inferno-tempest' THEN 'auras/v2/storm-inferno-tempest.png'
                END
            WHERE aura_id IN ('storm-verdant-tempest', 'storm-inferno-tempest')
              AND cosmetic_slot = 'STORM_AURA'
            """
        )
    )
