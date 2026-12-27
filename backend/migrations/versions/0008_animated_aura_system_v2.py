"""Add non-destructive animated Aura V2 configuration and settings."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008_animated_aura_system_v2"
down_revision: Union[str, Sequence[str], None] = "0007_character_system_v1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("character_evolutions", sa.Column("default_aura_type", sa.String(length=24)))
    op.add_column("character_evolutions", sa.Column("default_aura_color", sa.String(length=24)))
    op.add_column("character_evolutions", sa.Column("secondary_aura_type", sa.String(length=24)))
    op.add_column("character_evolutions", sa.Column("secondary_aura_color", sa.String(length=24)))
    op.add_column(
        "character_settings",
        sa.Column("aura_customized", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("character_settings", sa.Column("equipped_aura_type", sa.String(length=24)))
    op.add_column("character_settings", sa.Column("equipped_aura_color", sa.String(length=24)))
    op.add_column(
        "character_settings", sa.Column("equipped_secondary_aura_type", sa.String(length=24))
    )
    op.add_column(
        "character_settings", sa.Column("equipped_secondary_aura_color", sa.String(length=24))
    )
    op.execute(
        sa.text(
            """
            UPDATE character_evolutions
            SET default_aura_type = CASE stable_id
                    WHEN 'novice-adventurer' THEN 'sparkle'
                    WHEN 'adventure-runner' THEN 'power'
                    WHEN 'crimson-guardian' THEN 'flame'
                    WHEN 'orathian-champion' THEN 'flame'
                END,
                default_aura_color = CASE stable_id
                    WHEN 'novice-adventurer' THEN 'blue'
                    WHEN 'adventure-runner' THEN 'green'
                    WHEN 'crimson-guardian' THEN 'red'
                    WHEN 'orathian-champion' THEN 'gold'
                END,
                secondary_aura_type = CASE stable_id
                    WHEN 'orathian-champion' THEN 'sparkle'
                    ELSE NULL
                END,
                secondary_aura_color = CASE stable_id
                    WHEN 'orathian-champion' THEN 'gold'
                    ELSE NULL
                END
            WHERE stable_id IN (
                'novice-adventurer', 'adventure-runner', 'crimson-guardian', 'orathian-champion'
            )
            """
        )
    )
    op.bulk_insert(
        sa.table(
            "character_assets",
            sa.column("asset_id", sa.String()),
            sa.column("kind", sa.String()),
            sa.column("source_path", sa.String()),
            sa.column("mime_type", sa.String()),
            sa.column("width", sa.Integer()),
            sa.column("height", sa.Integer()),
            sa.column("active", sa.Boolean()),
        ),
        [
            {
                "asset_id": f"aura-v2-{aura_type}-atlas",
                "kind": "aura_atlas",
                "source_path": f"auras/v2/aura-{aura_type}-atlas.png",
                "mime_type": "image/png",
                "width": 1024,
                "height": 512,
                "active": True,
            }
            for aura_type in ("flame", "power", "shield", "orbit", "sparkle")
        ],
    )
    op.alter_column("character_settings", "aura_customized", server_default=None)


def downgrade() -> None:
    op.drop_column("character_settings", "equipped_secondary_aura_color")
    op.drop_column("character_settings", "equipped_secondary_aura_type")
    op.drop_column("character_settings", "equipped_aura_color")
    op.drop_column("character_settings", "equipped_aura_type")
    op.drop_column("character_settings", "aura_customized")
    op.drop_column("character_evolutions", "secondary_aura_color")
    op.drop_column("character_evolutions", "secondary_aura_type")
    op.drop_column("character_evolutions", "default_aura_color")
    op.drop_column("character_evolutions", "default_aura_type")
