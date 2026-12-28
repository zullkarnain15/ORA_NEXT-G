"""Keep the supplied Inferno Crown floating while preserving its full frame."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0012_head_crown_v2"
down_revision: Union[str, Sequence[str], None] = "0011_head_effect_float_v2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET offset_y = -66.00
            WHERE aura_id = 'crown-inferno'
              AND cosmetic_slot = 'HEAD_EFFECT'
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET offset_y = -78.00
            WHERE aura_id = 'crown-inferno'
              AND cosmetic_slot = 'HEAD_EFFECT'
            """
        )
    )
