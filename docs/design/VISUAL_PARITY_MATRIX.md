# Visual parity matrix

| Screen | Legacy source reference | React review image (local, ignored) | Preserved | Difference requiring owner review |
|---|---|---|---|---|
| Login | `login_screen.dart:44-112` | `screenshots/local/login-375.png` | centered stack, ORA icon/title, NIK/PIN card | synthetic login, refreshed palette |
| Home | `home_screen.dart:38-127`, `:246-289` | `screenshots/local/home-375.png` | Awan, Adventurer Card, status, last adventure | synthetic statistics; no real route map |
| Quest | `quest_screen.dart:75-117`, `:197-287` | `screenshots/local/quest-375.png` | board, progress, claim state | tabs and values are preview only |
| Run | `run_screen.dart:25-27`, `:136-159`, `:272-325` | `screenshots/local/run-375.png` | title, metrics, run controls | GPS disabled; timer static |
| Guild | `guild_screen.dart:39-82`, `:131-165` | `screenshots/local/guild-375.png` | tabs, guild statistics | no verified separate emblem file |
| Profile | `profile_screen.dart:61-75`, `:102-203` | `screenshots/local/profile-375.png` | status, RPG stats, log | synthetic identity; settings flow deferred |

Side-by-side comparison is available locally by opening the Flutter source location alongside the listed screenshot. Rendered legacy screenshots containing sanitized synthetic data were not available. Layout equivalence is therefore **source-based, pending owner visual comparison**.
