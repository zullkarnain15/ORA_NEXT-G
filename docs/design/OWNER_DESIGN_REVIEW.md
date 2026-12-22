# Owner design review

Status: ready for local review; **visual approval pending owner decision**.

1. Run `./scripts/prepare-local-ora-assets.ps1` and `npm run dev --prefix frontend -- --host 127.0.0.1 --port 15173` from the project root.
2. Open `http://127.0.0.1:15173/prototype/login`. Enter any synthetic NIK and PIN; the form opens Home without authentication.
3. Navigate Home, Quest, Run, Guild, and You using the bottom navigation. Quest and Guild tabs switch sample views; Run controls simulate status and a finish dialog.
4. Review 24 local screenshots in `docs/design/screenshots/local/`, at 375, 768, 1024, and 1440 px. These are ignored by Git because they show original assets with redistribution approval pending.

Please review the logo/icon scale, Awan presentation, five-item navigation, card density, palette, and differences in `VISUAL_PARITY_MATRIX.md`. The prototype does not calculate XP, access GPS, authenticate, claim rewards, or write participant data. Public redistribution approval remains needed for ORA images; the exact legacy font file provenance also needs confirmation.
