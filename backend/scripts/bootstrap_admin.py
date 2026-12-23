"""Create or rotate one admin account from environment variables only.

Required: ORA_DATABASE_URL, ORA_ADMIN_USERNAME, ORA_ADMIN_PASSWORD.
Optional: ORA_ADMIN_ROLE (SUPER_ADMIN, ADMIN, VIEWER; default VIEWER).
"""

from __future__ import annotations

import os
from uuid import uuid4

from sqlalchemy import select

from app.admin_services import ROLE_PERMISSIONS, seed_admin_catalog
from app.database import configured_engine, session_factory
from app.models import AdminCredential, AdminRole
from app.security import hash_pin


def main() -> None:
    username = os.environ.get("ORA_ADMIN_USERNAME", "").strip().lower()
    password = os.environ.get("ORA_ADMIN_PASSWORD", "")
    role_code = os.environ.get("ORA_ADMIN_ROLE", "VIEWER").strip().upper()
    if not username or not password or role_code not in ROLE_PERMISSIONS:
        raise SystemExit("Set ORA_ADMIN_USERNAME, ORA_ADMIN_PASSWORD, and a valid ORA_ADMIN_ROLE.")
    engine = configured_engine()
    if engine is None:
        raise SystemExit("ORA_DATABASE_URL is required.")
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.scalar(select(AdminRole).where(AdminRole.code == role_code))
        account = session.scalar(select(AdminCredential).where(AdminCredential.username == username))
        if account is None:
            account = AdminCredential(id=uuid4(), username=username, credential_hash=hash_pin(password), role_id=role.id, active=True)
            session.add(account)
        else:
            account.credential_hash = hash_pin(password)
            account.role_id = role.id
            account.active = True
        session.commit()
    print(f"Admin account provisioned: {username} ({role_code})")


if __name__ == "__main__":
    main()
