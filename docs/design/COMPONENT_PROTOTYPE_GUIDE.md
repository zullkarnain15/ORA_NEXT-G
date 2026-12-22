# Component prototype guide

On first use, run `./scripts/prepare-local-ora-assets.ps1 -LegacyRoot <local Flutter repository path>` from the project root. Later runs can omit `-LegacyRoot` because the path is stored in ignored local configuration. Then run `npm run dev --prefix frontend -- --host 127.0.0.1 --port 15173`. Open `http://127.0.0.1:15173/prototype/login`. Stop only that terminal's Vite process with Ctrl+C.

The prototype is available only through `import.meta.env.DEV` in `frontend/src/App.tsx`. Production builds retain the foundation screen. `frontend/vite.config.ts` removes `dist/local-ora-assets` after building. Public CI therefore uses fallback ORA labels if assets are absent.

Components `Asset`, `Panel`, `Stat`, and `Progress` live in `frontend/src/prototype/Prototype.tsx`. Interaction and screen layouts are in that file. Colors, borders, spacing, safe areas, and typography are in `frontend/src/prototype/prototype.css`. Eight color values are centralized there as tokens. Change minor visual details there without touching backend code.

The local script copies legacy images, Awan, and font into ignored `frontend/public/local-ora-assets`. `frontend/.ora-assets.local.json` records the absolute source path and is ignored. Do not add this directory or local screenshots to Git. The font family is licensed as SIL OFL 1.1 in the [Google Fonts source](https://github.com/google/fonts/blob/main/ofl/pressstart2p/OFL.txt); the exact legacy TTF provenance still needs confirmation before public redistribution.
