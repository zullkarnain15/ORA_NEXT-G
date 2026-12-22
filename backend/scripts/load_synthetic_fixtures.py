from app.database import configured_engine, session_factory
from app.fixtures import seed_synthetic_data


def main() -> None:
    engine = configured_engine()
    if engine is None:
        raise SystemExit("ORA_DATABASE_URL must be set before loading synthetic fixtures.")
    with session_factory(engine)() as session, session.begin():
        result = seed_synthetic_data(session)
    print("Loaded deterministic artificial fixtures:", result)


if __name__ == "__main__":
    main()
