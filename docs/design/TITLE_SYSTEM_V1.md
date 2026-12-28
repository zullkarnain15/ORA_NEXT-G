# Title System & RPG Player Identity HUD V1

## Scope

- Nine static title catalog entries: Classic Bronze/Silver/Gold, Royal Emerald/Imperial Gold/Amethyst, and Elemental Inferno/Frost/Thunder.
- `TEXT` and `NAMEPLATE` display types use the supplied `_design/ORA_Title_Nameplate_V1` artwork without animation or particles.
- Avatar portraits use the supplied `_design/ORA_Avatar_Portrait_V1` artwork and follow the active character evolution with a novice fallback.
- Player identity HUD is shared by Home and Profile; CharacterRenderer places the active title below the character feet.

## Persistence and rules

- Migration: `0018_title_system_v1`.
- Catalog: `title_catalog`.
- Ownership: `title_ownerships` with a participant/title unique constraint.
- Active title: `participant_title_settings`.
- Unlock methods: `LEVEL`, `QUEST_REWARD`, and `MANUAL_GRANT`.
- Quest title rewards are configured by `reward_title_id` and granted idempotently during quest claim.
- Disabled titles remain owned but cannot be equipped.

## API

- Participant: `GET /api/v1/titles`, `PUT /api/v1/titles/equip`.
- Admin: `GET/POST /api/v1/admin/titles`, `PATCH /api/v1/admin/titles/{title_id}`, `GET /api/v1/admin/titles/{title_id}/owners`, and `POST /api/v1/admin/titles/{title_id}/grant`.

## Visual validation

Generated locally at `docs/design/screenshots/local/title-system-v1/`:

- `home-without-title.png`
- `home-with-nameplate-title.png`
- `you-rpg-profile.png`
- `customize-title-collection.png`
- `title-selection-sheet.png`
- `avatar-portrait-evolutions.png`
- `admin-title-master.png`
- `admin-title-edit-preview.png`
- `admin-quest-title-reward.png`

The capture script is `frontend/scripts/capture-title-system.mjs` and uses the local Vite app with mocked read-only capture data.
