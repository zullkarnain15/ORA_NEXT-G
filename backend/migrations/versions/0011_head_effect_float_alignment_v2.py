"""Raise Halo and Inferno Crown for a deliberate floating head anchor."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0011_head_effect_float_v2"
down_revision: Union[str, Sequence[str], None] = "0010_head_effect_cosmetics_v1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET offset_y = CASE aura_id
                WHEN 'halo-blue' THEN -80.00
                WHEN 'halo-gold' THEN -80.00
                WHEN 'crown-inferno' THEN -78.00
            END
            WHERE aura_id IN ('halo-blue', 'halo-gold', 'crown-inferno')
              AND cosmetic_slot = 'HEAD_EFFECT'
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET offset_y = CASE aura_id
                WHEN 'halo-blue' THEN -60.00
                WHEN 'halo-gold' THEN -60.00
                WHEN 'crown-inferno' THEN -58.00
            END
            WHERE aura_id IN ('halo-blue', 'halo-gold', 'crown-inferno')
              AND cosmetic_slot = 'HEAD_EFFECT'
            """
        )
    )
