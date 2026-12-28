import type { CSSProperties } from 'react';
import type { TitleData } from '../types';
import classicBronze from '../assets/orathia/titles/nameplates/classic/bronze.png';
import classicSilver from '../assets/orathia/titles/nameplates/classic/silver.png';
import classicGold from '../assets/orathia/titles/nameplates/classic/gold.png';
import royalEmerald from '../assets/orathia/titles/nameplates/royal/emerald.png';
import royalImperialGold from '../assets/orathia/titles/nameplates/royal/imperial-gold.png';
import royalAmethyst from '../assets/orathia/titles/nameplates/royal/amethyst.png';
import elementalInferno from '../assets/orathia/titles/nameplates/elemental/inferno.png';
import elementalFrost from '../assets/orathia/titles/nameplates/elemental/frost.png';
import elementalThunder from '../assets/orathia/titles/nameplates/elemental/thunder.png';

const nameplateAssets: Record<string, string> = {
  'nameplates/classic/bronze.png': classicBronze,
  'nameplates/classic/silver.png': classicSilver,
  'nameplates/classic/gold.png': classicGold,
  'nameplates/royal/emerald.png': royalEmerald,
  'nameplates/royal/imperial-gold.png': royalImperialGold,
  'nameplates/royal/amethyst.png': royalAmethyst,
  'nameplates/elemental/inferno.png': elementalInferno,
  'nameplates/elemental/frost.png': elementalFrost,
  'nameplates/elemental/thunder.png': elementalThunder,
};

function outlineStyle(title: TitleData) {
  const outline = title.text_outline;
  if (!outline?.color) return undefined;
  const width = Math.max(1, outline.width ?? 1);
  return `-${width}px -${width}px 0 ${outline.color}, ${width}px -${width}px 0 ${outline.color}, -${width}px ${width}px 0 ${outline.color}, ${width}px ${width}px 0 ${outline.color}`;
}

export function TitleRenderer({
  title,
  mode = 'standalone',
  className = '',
}: {
  title?: TitleData | null;
  mode?: 'standalone' | 'hud' | 'character';
  className?: string;
}) {
  if (!title) return null;
  const asset = title.nameplate_asset_ref
    ? nameplateAssets[title.nameplate_asset_ref]
    : undefined;
  const gradient = title.text_gradient?.colors;
  const textStyle: CSSProperties = {
    color: title.text_color ?? '#F4E7C5',
    textShadow: outlineStyle(title),
    ...(gradient?.length
      ? {
          backgroundImage: `linear-gradient(${title.text_gradient?.angleDeg ?? 180}deg, ${gradient.join(', ')})`,
          backgroundClip: 'text',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }
      : {}),
  };
  const glow = title.glow_config?.enabled
    ? `0 0 ${title.glow_config.blur ?? 8}px ${title.glow_config.color ?? title.text_color ?? '#F4E7C5'}`
    : undefined;
  if (asset) {
    const safe = title.nameplate_text_safe_area ?? { x: 106, y: 56, width: 556, height: 48 };
    // OraPixel uses square monospace cells. Reserve a cell of padding for the outline.
    const cells = Array.from(title.name.toUpperCase()).length + 1;
    const fontSize = Math.min(safe.width / cells, safe.height * 0.8);
    return (
      <span
        className={`ora-title ora-title--nameplate ora-title--${mode} ${className}`.trim()}
        role="img"
        aria-label={title.name}
        style={{ backgroundImage: `url(${asset})`, boxShadow: glow }}
      >
        <span
          className="ora-title__nameplate-text"
          style={{
            ...textStyle,
            fontSize: `${(fontSize / 768) * 100}cqw`,
            left: `${(safe.x / 768) * 100}%`,
            top: `${(safe.y / 160) * 100}%`,
            width: `${(safe.width / 768) * 100}%`,
            height: `${(safe.height / 160) * 100}%`,
          }}
        >
          {title.name}
        </span>
      </span>
    );
  }
  return (
    <span
      className={`ora-title ora-title--text ora-title--${mode} ${className}`.trim()}
      style={{ ...textStyle, textShadow: [outlineStyle(title), glow].filter(Boolean).join(', ') || undefined }}
      title={title.name}
    >
      {title.name}
    </span>
  );
}
