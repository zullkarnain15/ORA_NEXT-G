"""Add the non-destructive Character System V1 master and ownership tables."""

from datetime import UTC, datetime
from typing import Sequence, Union
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0007_character_system_v1"
down_revision: Union[str, Sequence[str], None] = "0006_run_module_feature_flags"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


CHARACTERS = (
    (
        "novice-adventurer",
        "Novice Adventurer",
        1,
        9,
        "#4D9DE0",
        None,
        "characters/v1/novice-adventurer.png",
        0,
    ),
    (
        "adventure-runner",
        "Adventure Runner",
        10,
        24,
        "#6F8F4E",
        None,
        "characters/v1/adventure-runner.png",
        1,
    ),
    (
        "crimson-guardian",
        "Crimson Guardian",
        25,
        49,
        "#FF8379",
        "red-foot-aura",
        "characters/v1/crimson-guardian.png",
        2,
    ),
    (
        "orathian-champion",
        "Orathian Champion",
        50,
        None,
        "#F6C65B",
        "gold-body-aura,star-glow",
        "characters/v1/orathian-champion.png",
        3,
    ),
)

ASSETS = (
    ("novice-adventurer", "sprite", "characters/v1/novice-adventurer.png", "image/png", 543, 724),
    ("adventure-runner", "sprite", "characters/v1/adventure-runner.png", "image/png", 543, 724),
    ("crimson-guardian", "sprite", "characters/v1/crimson-guardian.png", "image/png", 543, 724),
    ("orathian-champion", "sprite", "characters/v1/orathian-champion.png", "image/png", 543, 724),
    ("red-foot-aura", "effect", "characters/v1/effects/red-foot-aura.png", "image/png", 543, 724),
    ("gold-body-aura", "effect", "characters/v1/effects/gold-body-aura.png", "image/png", 543, 724),
    ("star-glow", "effect", "characters/v1/effects/star-glow.png", "image/png", 543, 724),
)


def upgrade() -> None:
    op.create_table(
        "character_evolution_versions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=True),
        sa.Column("applied_by", sa.String(length=120), nullable=True),
        sa.Column("applied_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("version", name="uq_character_evolution_version"),
    )
    op.create_table(
        "character_evolutions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("version_id", sa.UUID(), nullable=False),
        sa.Column("stable_id", sa.String(length=80), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("min_level", sa.Integer(), nullable=False),
        sa.Column("max_level", sa.Integer(), nullable=True),
        sa.Column("theme_color", sa.String(length=32), nullable=False),
        sa.Column("visual_effect", sa.String(length=160), nullable=True),
        sa.Column("sprite_asset", sa.String(length=240), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["version_id"], ["character_evolution_versions.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("version_id", "stable_id", name="uq_character_evolution_version_id"),
        sa.CheckConstraint("min_level >= 1", name="ck_character_evolution_min_level"),
        sa.CheckConstraint(
            "max_level IS NULL OR max_level >= min_level", name="ck_character_evolution_level_range"
        ),
    )
    op.create_table(
        "character_assets",
        sa.Column("asset_id", sa.String(length=120), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("source_path", sa.String(length=240), nullable=False),
        sa.Column("mime_type", sa.String(length=80), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("asset_id"),
    )
    op.create_table(
        "character_ownerships",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("participant_id", sa.UUID(), nullable=False),
        sa.Column("character_id", sa.String(length=80), nullable=False),
        sa.Column("unlocked_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["participant_id"], ["participants.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("participant_id", "character_id", name="uq_character_ownership"),
    )
    op.create_index(
        "ix_character_ownership_participant", "character_ownerships", ["participant_id"]
    )
    op.create_table(
        "character_settings",
        sa.Column("participant_id", sa.UUID(), nullable=False),
        sa.Column("mode", sa.String(length=16), nullable=False),
        sa.Column("equipped_character_id", sa.String(length=80), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["participant_id"], ["participants.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("participant_id"),
    )
    op.create_table(
        "character_audit_history",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("actor", sa.String(length=120), nullable=False),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("config_version", sa.Integer(), nullable=True),
        sa.Column("detail", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    now = datetime.now(UTC)
    version_id = uuid4()
    op.bulk_insert(
        sa.table(
            "character_evolution_versions",
            sa.column("id", sa.UUID()),
            sa.column("version", sa.Integer()),
            sa.column("status", sa.String()),
            sa.column("created_by", sa.String()),
            sa.column("applied_by", sa.String()),
            sa.column("applied_at", sa.DateTime(timezone=True)),
            sa.column("created_at", sa.DateTime(timezone=True)),
            sa.column("updated_at", sa.DateTime(timezone=True)),
        ),
        [
            {
                "id": version_id,
                "version": 1,
                "status": "ACTIVE",
                "created_by": "system",
                "applied_by": "system",
                "applied_at": now,
                "created_at": now,
                "updated_at": now,
            }
        ],
    )
    character_table = sa.table(
        "character_evolutions",
        sa.column("id", sa.UUID()),
        sa.column("version_id", sa.UUID()),
        sa.column("stable_id", sa.String()),
        sa.column("name", sa.String()),
        sa.column("min_level", sa.Integer()),
        sa.column("max_level", sa.Integer()),
        sa.column("theme_color", sa.String()),
        sa.column("visual_effect", sa.String()),
        sa.column("sprite_asset", sa.String()),
        sa.column("enabled", sa.Boolean()),
        sa.column("sort_order", sa.Integer()),
    )
    op.bulk_insert(
        character_table,
        [
            {
                "id": uuid4(),
                "version_id": version_id,
                "stable_id": stable_id,
                "name": name,
                "min_level": minimum,
                "max_level": maximum,
                "theme_color": color,
                "visual_effect": effect,
                "sprite_asset": sprite,
                "enabled": True,
                "sort_order": order,
            }
            for stable_id, name, minimum, maximum, color, effect, sprite, order in CHARACTERS
        ],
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
                "asset_id": asset_id,
                "kind": kind,
                "source_path": path,
                "mime_type": mime,
                "width": width,
                "height": height,
                "active": True,
            }
            for asset_id, kind, path, mime, width, height in ASSETS
        ],
    )


def downgrade() -> None:
    op.drop_table("character_audit_history")
    op.drop_table("character_settings")
    op.drop_index("ix_character_ownership_participant", table_name="character_ownerships")
    op.drop_table("character_ownerships")
    op.drop_table("character_assets")
    op.drop_table("character_evolutions")
    op.drop_table("character_evolution_versions")
