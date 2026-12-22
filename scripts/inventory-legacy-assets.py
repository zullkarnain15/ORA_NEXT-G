from pathlib import Path
from struct import unpack
import json

legacy = Path(json.loads(Path('frontend/.ora-assets.local.json').read_text(encoding='utf-8-sig'))['legacyRoot'])
out = Path('docs/design/LEGACY_VISUAL_ASSET_INVENTORY.md')
out.parent.mkdir(parents=True, exist_ok=True)
lines = [
    '# Legacy visual asset inventory', '',
    'Source: read-only legacy Flutter asset directory; references below are relative to that repository.',
    'Ownership and public redistribution require owner review. Presence in the Flutter repository is not proof of license.',
    'All assets are suitable for local React preview as static images or a local font; none is committed to this public repository.',
    '', '| Asset | Format / dimensions | Legacy source | UI usage | Ownership / license | React approach |',
    '|---|---|---|---|---|---|',
]
for path in sorted((legacy / 'assets').rglob('*')):
    if not path.is_file():
        continue
    relative = path.relative_to(legacy).as_posix()
    if path.suffix.lower() == '.png':
        data = path.read_bytes()[:24]
        dimensions = f'{unpack(">II", data[16:24])[0]}×{unpack(">II", data[16:24])[1]}' if data[:8] == b'\x89PNG\r\n\x1a\n' else 'unverified'
    else:
        dimensions = 'font file'
    name = path.stem.lower()
    usage = ('mascot / sprite' if 'awan' in relative else 'display typography' if path.suffix.lower() == '.ttf' else 'branding / icon' if name in {'app', 'oto_runners'} else 'screen icon / illustration')
    ownership = 'third-party license requires verification' if path.suffix.lower() == '.ttf' else 'ORA visual asset; public redistribution pending'
    approach = 'local @font-face; public fallback' if path.suffix.lower() == '.ttf' else 'local image; pixelated rendering; public placeholder'
    lines.append(f'| `{path.name}` | `{path.suffix.lower()}` {dimensions} | `{relative}` | {usage} | {ownership} | {approach} |')
lines += ['', 'Flutter declares `assets/images/`, `assets/mascot/awan/`, and `assets/fonts/press_start_2p.ttf` in `pubspec.yaml` (flutter assets/fonts section).',
          'The legacy font directory has no license file. The [Google Fonts upstream family](https://github.com/google/fonts/blob/main/ofl/pressstart2p/OFL.txt) uses SIL OFL 1.1; the exact legacy TTF provenance has not been matched, so this file remains local only.',
          'Guild emblems, reward badges, splash assets, and sprite sheets were not identified as separate files in this asset directory; screen widgets may draw some visuals in code.']
out.write_text('\n'.join(lines) + '\n', encoding='utf-8')
