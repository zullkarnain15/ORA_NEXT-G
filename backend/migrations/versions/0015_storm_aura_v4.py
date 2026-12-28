"""Add independent Storm Aura width and height controls for V4 visuals."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0015_storm_aura_v4"
down_revision: Union[str, Sequence[str], None] = "0014_storm_aura_v2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "aura_catalog",
        sa.Column(
            "display_width",
            sa.Numeric(5, 2),
            nullable=False,
            server_default=sa.text("1.00"),
        ),
    )
    op.add_column(
        "aura_catalog",
        sa.Column(
            "display_height",
            sa.Numeric(5, 2),
            nullable=False,
            server_default=sa.text("1.00"),
        ),
    )
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET display_scale = 1.10,
                display_width = 1.10,
                display_height = 1.18,
                opacity = 0.500,
                asset_ref = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'auras/v4/storm-emerald-tempest.png'
                    WHEN 'storm-inferno-tempest' THEN 'auras/v4/storm-astral-tempest.png'
                    ELSE asset_ref
                END
            WHERE cosmetic_slot = 'STORM_AURA'
            """
        )
    )
    op.alter_column("aura_catalog", "display_width", server_default=None)
    op.alter_column("aura_catalog", "display_height", server_default=None)


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE aura_catalog
            SET display_scale = 1.10,
                opacity = 1.000,
                asset_ref = CASE aura_id
                    WHEN 'storm-verdant-tempest' THEN 'auras/v2/storm-emerald-tempest.png'
                    WHEN 'storm-inferno-tempest' THEN 'auras/v2/storm-astral-tempest.png'
                    ELSE asset_ref
                END
            WHERE cosmetic_slot = 'STORM_AURA'
            """
        )
    )
    op.drop_column("aura_catalog", "display_height")
    op.drop_column("aura_catalog", "display_width")
