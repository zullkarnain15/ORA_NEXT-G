"""add admin account lifecycle fields

Revision ID: 0003_admin_account_lifecycle
Revises: 0002_admin_strava_boundaries
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003_admin_account_lifecycle"
down_revision: Union[str, Sequence[str], None] = "0002_admin_strava_boundaries"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "admin_credentials",
        sa.Column(
            "must_change_password",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "admin_credentials",
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("admin_credentials", "last_login_at")
    op.drop_column("admin_credentials", "must_change_password")
