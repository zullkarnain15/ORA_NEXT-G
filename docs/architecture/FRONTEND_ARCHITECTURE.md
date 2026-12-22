# Frontend Architecture

## Structure

```text
app/
  shell/              navigation, session gate, responsive layout
  features/
    auth/             login, activation, session expiry
    dashboard/        stats, quests, activity summary
    activities/       run, history, import, sync status
    guilds/           guild directory and statistics
    leaderboard/      scoped ranking views
    attendance/       event list, camera/QR gate, result
    profile/          nickname and account controls
    admin/            privileged Admin Center routes
  shared/
    ui/               tokens and reusable accessible components
    api/              typed client, error envelope, request IDs
    storage/          IndexedDB repositories and queue
    pwa/              manifest, update, share-target adapters
```

## ORA visual identity

All future frontend modules use the owner-approved ORA_NEXT-G brand identity: SNES 16-bit pixel art, retro RPG adventure, classic RPG gamification, and lightweight pixel-sprite animation on a modern mobile-first PWA. The original ORA logo, icons, guild emblems, mascots, badges, approved layouts, and visual characteristics are preserved.

The centralized token source is `design-system/ora_next-g/MASTER.md`. Required palette tokens are Classic Red `#E52521`, Sky Blue `#049CD8`, Grass Green `#43B047`, Coin Gold `#FBD000`, Brick Orange `#E87D2B`, Earth Brown `#8B4513`, Warm Cream `#FFF4D6`, and Pixel Black `#202020`. Components consume semantic token aliases rather than raw color literals.

## Shared component contract

The App Shell contains responsive navigation: bottom navigation on phones, adaptive rail/header on tablet/desktop. Dashboard, Quest, Run/Activity History, Guild, Leaderboard, Profile, Event/QR Attendance, and Admin views use shared cards, buttons, tables, status banners, dialogs, loading/error/empty states, and typography/color tokens.

Small UI changes should be made through tokens and component props, not backend changes or duplicated page CSS. Accessibility includes keyboard navigation, focus states, labels, reduced-motion support, readable contrast, and non-camera fallback paths.

UI/UX Pro Max is mandatory for design and implementation work. Rendered screenshots must be reviewed at mobile and desktop sizes before a frontend sprint is accepted. Do not redesign unrelated screens without owner approval.

## State ownership

- Server state: query/cache layer with explicit freshness and invalidation.
- Session state: auth boundary; expiry clears protected requests and pauses queued uploads.
- Local state: form/view state only.
- Offline state: IndexedDB queue with server acknowledgments and idempotency IDs.
