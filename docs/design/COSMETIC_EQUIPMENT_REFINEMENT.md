# Cosmetic Equipment Refinement

## Equipment model

The participant cosmetic equipment model exposes exactly three authoritative
slots:

- `PRIMARY_AURA`: one main body or storm effect.
- `SECONDARY_AURA`: one companion effect, including Orbit and Sparkle.
- `HEAD_ACCESSORY`: one Halo or Crown effect.

Every slot is optional. Re-equipping an item in a slot replaces the previous
item in that slot. Title and Wings are intentionally not part of this model.

## Data migration

Migration `0017_cosmetic_equipment_slots` converts catalog rows by visual
function while preserving cosmetic IDs, ownership, equipped state, unlock
rules, animation configuration, opacity, dimensions, offsets, asset paths, and
previews. Legacy Orbit/Sparkle body selections are promoted to the secondary
slot when needed. Conflicting legacy primary references are normalized
deterministically without deleting ownership records.

The backend remains authoritative for active status, ownership, unlock checks,
slot compatibility, and replacement behavior. The equipment API accepts the
slot-specific IDs `primary_aura_id`, `secondary_aura_id`, and
`head_accessory_id`; legacy fields remain compatibility aliases for existing
clients.

## Admin and participant UI

Admin Cosmetic Management edits the persisted `cosmetic_slot` value through
the existing data-driven editor. Participant Customize presents exactly three
cards: Primary Aura, Secondary Aura, and Halo & Crown. Each selection sheet
shows locked, unlocked, equipped, none, preview, confirm, and cancel states.

The compact layout was checked at 360, 375, 390, 412, and 430 px portrait
widths with no horizontal overflow. Validation screenshots are stored under
`docs/design/screenshots/local/cosmetic-equipment-refinement/`.

UI/UX Pro Max guidance was applied for mobile-first layout, readable 15 px
controls, 44 px touch targets, reduced-motion compatibility, and accessible
selection states.
