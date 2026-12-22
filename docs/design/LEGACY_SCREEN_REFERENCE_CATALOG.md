# Legacy screen reference catalog

Read-only source: local legacy Flutter repository (path stored in ignored local configuration). The Flutter widgets below are verified source references; no sanitized legacy rendered screenshots were available, so visual parity is judged against source structure and locally rendered React screenshots.

| Screen | Verified Flutter reference | Layout and flow | Prototype |
|---|---|---|---|
| Login | `lib/features/auth/presentation/login_screen.dart:44-112` | Safe-area centered column, run icon, ORA title, RPG badge, NIK/PIN card | `/prototype/login` |
| Home | `lib/features/dashboard/presentation/home_screen.dart:38-127`, `:246-289` | Greeting/Awan, Adventurer Card, level, XP, adventures, distance, last adventure | `/prototype/home` |
| Quest | `lib/features/dashboard/presentation/quest_screen.dart:75-117`, `:197-287` | Quest Board, active missions, progress, claim state | `/prototype/quest` |
| Run | `lib/features/tracking/presentation/run_screen.dart:25-27`, `:136-159`, `:272-325` | GPS status, metrics, start/pause/resume/finish | `/prototype/run` |
| Guild | `lib/features/dashboard/presentation/guild_screen.dart:39-82`, `:131-165` | Guild Hall, members/rank/guild tabs, guild stats | `/prototype/guild` |
| Profile | `lib/features/dashboard/presentation/profile_screen.dart:61-75`, `:102-203` | Status, RPG stats, adventure log, settings affordance | `/prototype/profile` |
| Navigation | `lib/app/app_shell.dart:27-53` | Home, Quest, Run, Guild, You destinations with image icons | five-item bottom nav |

Additional legacy screens found in `lib/features/auth/presentation/activation_screen.dart`, `lib/features/attendance/presentation/attendance_scanner_screen.dart`, and `lib/features/activity_import/presentation/activity_import_screen.dart`. They remain outside this six-screen prototype. Splash, standalone leaderboard, reward, settings, and activity-detail pages were not verified as separate route files in the inspected Flutter presentation tree; leaderboard is a Guild tab.
